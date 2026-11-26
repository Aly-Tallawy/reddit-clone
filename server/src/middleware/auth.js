const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Pulls the token out of "Authorization: Bearer <token>".
const getToken = (req) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.split(' ')[1];
};

// REQUIRED login. Use on any route that needs to know who the user is.
const protect = async (req, res, next) => {
  const token = getToken(req);
  if (!token) {
    return res.status(401).json({ message: 'Not logged in' });
  }

  try {
    // 1. Verify signature + expiry. Throws if forged or expired.
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // 2. The user might have been deleted after the token was issued.
    // passwordChangedAt has select:false, so request it explicitly.
    const user = await User.findById(decoded.id).select('+passwordChangedAt');
    if (!user) {
      return res.status(401).json({ message: 'User no longer exists' });
    }

    // Token issued BEFORE the last password change: no longer valid.
    if (user.changedPasswordAfter(decoded.iat)) {
      return res.status(401).json({ message: 'Password was changed, please log in again' });
    }
    // 3. Attach to the request. Every later handler can read req.user.
    req.user = user;
    next();
  } catch (err) {
    const message =
      err.name === 'TokenExpiredError' ? 'Session expired, please log in again' : 'Invalid token';
    return res.status(401).json({ message });
  }
};

// OPTIONAL login. Never blocks; sets req.user if a valid token exists.
const optionalAuth = async (req, res, next) => {
  const token = getToken(req);
  if (!token) return next();

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id);
  } catch {
    // Bad token on a public route: just treat as a guest.
  }
  next();
};

// ROLE check. Must come AFTER protect, e.g. protect, restrictTo('admin').
const restrictTo = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission' });
  }
  next();
};

module.exports = { protect, optionalAuth, restrictTo };