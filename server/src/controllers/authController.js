const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Create a signed token holding ONLY the user id.
const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

// Turn Mongoose errors into clean JSON. Reused by userController.
const handleDbError = (err, res) => {
  // Schema validation failed (missing field, too short, bad email...)
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors).map((e) => e.message).join(', ');
    return res.status(400).json({ message });
  }
  // Unique index violated (username or email already taken)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(409).json({ message: `${field} is already taken` });
  }
  console.error(err);
  return res.status(500).json({ message: 'Server error' });
};

// POST /api/auth/register   body: { username, email, password }
const register = async (req, res) => {
  const { username, email, password } = req.body || {};

  try {
    // The pre('save') hook in User.js hashes the password automatically.
    const user = await User.create({ username, email, password });
    const token = signToken(user._id);
    res.status(201).json({ token, user }); // toJSON strips the password
  } catch (err) {
    handleDbError(err, res);
  }
};

// POST /api/auth/login   body: { email, password }
const login = async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  try {
    // password has select:false, so ask for it explicitly here.
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

    // Same message for both cases, so attackers can't tell which emails exist.
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = signToken(user._id);
    res.json({ token, user });
  } catch (err) {
    handleDbError(err, res);
  }
};

// POST /api/auth/logout
// JWTs are stateless: the server keeps no session, so "logout" means
// the CLIENT deletes its token. This endpoint just confirms.
const logout = (req, res) => {
  res.json({ message: 'Logged out' });
};

// GET /api/auth/me   (protected): who am I? Used on page refresh.
const me = (req, res) => {
  res.json({ user: req.user });
};

module.exports = { register, login, logout, me, handleDbError };