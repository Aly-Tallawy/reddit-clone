const jwt = require("jsonwebtoken");
const User = require("../models/User");
const crypto = require("crypto");
const sendEmail = require("../utils/sendEmail");

// Create a signed token holding ONLY the user id.
const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

// Turn Mongoose errors into clean JSON. Reused by userController.
const handleDbError = (err, res) => {
  // Schema validation failed (missing field, too short, bad email...)
  if (err.name === "ValidationError") {
    const message = Object.values(err.errors)
      .map((e) => e.message)
      .join(", ");
    return res.status(400).json({ message });
  }
  // Unique index violated (username or email already taken)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(409).json({ message: `${field} is already taken` });
  }
  console.error(err);
  return res.status(500).json({ message: "Server error" });
};

// POST /api/auth/register   { signupToken, username, password }
const register = async (req, res) => {
  const { signupToken, username, password } = req.body || {};

  let email;
  try {
    const decoded = jwt.verify(signupToken || "", process.env.JWT_SECRET);
    if (decoded.purpose !== "signup") throw new Error("wrong token type");
    email = decoded.email;
  } catch {
    return res
      .status(401)
      .json({
        message: "Email not verified or session expired, please start again",
      });
  }

  try {
    const user = await User.create({ username, email, password });
    res.status(201).json({ token: signToken(user._id), user });
  } catch (err) {
    handleDbError(err, res);
  }
};

// POST /api/auth/login   body: { email, password }
const login = async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  try {
    // password has select:false, so ask for it explicitly here.
    const user = await User.findOne({ email: email.toLowerCase() }).select(
      "+password",
    );

    // Same message for both cases, so attackers can't tell which emails exist.
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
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
  res.json({ message: "Logged out" });
};

// GET /api/auth/me   (protected): who am I? Used on page refresh.
const me = (req, res) => {
  res.json({ user: req.user });
};

// POST /api/auth/forgot-password   body: { email }
const forgotPassword = async (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ message: "Email is required" });

  // Identical reply whether the email exists or not (no user enumeration).
  const reply = {
    message: "If that email is registered, a reset link has been sent",
  };

  try {
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.json(reply);

    // 1. Create the token; the hash + expiry are set on the document.
    const rawToken = user.createPasswordResetToken();
    // validateBeforeSave:false: we only changed the reset fields, and
    // the password isn't loaded (select:false), so skip full validation.
    await user.save({ validateBeforeSave: false });

    // 2. Email the RAW token inside a link to the React reset page.
    const resetUrl = `${process.env.CLIENT_URL}/reset-password/${rawToken}`;
    try {
      await sendEmail({
        to: user.email,
        subject: "Reset your password (valid for 15 minutes)",
        text:
          `Hi ${user.username},\n\n` +
          `Click the link below to set a new password:\n${resetUrl}\n\n` +
          `If you didn't ask for this, ignore this email. Your password won't change.`,
      });
    } catch (mailErr) {
      // Email failed: remove the unused token so it can't linger.
      user.passwordResetToken = undefined;
      user.passwordResetExpires = undefined;
      await user.save({ validateBeforeSave: false });
      console.error(mailErr);
      return res
        .status(500)
        .json({ message: "Could not send email, try again later" });
    }

    res.json(reply);
  } catch (err) {
    handleDbError(err, res);
  }
};

// POST /api/auth/reset-password/:token   body: { password }
const resetPassword = async (req, res) => {
  const { password } = req.body || {};
  if (!password || password.length < 6) {
    return res
      .status(400)
      .json({ message: "Password must be at least 6 characters" });
  }

  // Hash the token from the URL the SAME way, then compare to the stored hash.
  const hashed = crypto
    .createHash("sha256")
    .update(req.params.token)
    .digest("hex");

  try {
    const user = await User.findOne({
      passwordResetToken: hashed,
      passwordResetExpires: { $gt: new Date() }, // must not be expired
    });
    if (!user) {
      return res
        .status(400)
        .json({ message: "Reset link is invalid or has expired" });
    }

    // Set the new password and make the token single-use.
    user.password = password; // pre-save hook hashes it
    user.passwordResetToken = undefined; // and sets passwordChangedAt
    user.passwordResetExpires = undefined;
    await user.save();

    res.json({ message: "Password updated, you can now log in" });
  } catch (err) {
    handleDbError(err, res);
  }
};

module.exports = {
  register,
  login,
  logout,
  me,
  forgotPassword,
  resetPassword,
  handleDbError,
};
