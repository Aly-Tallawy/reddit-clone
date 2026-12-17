const User = require("../models/User");
const { handleDbError } = require("./authController");

// GET /api/users/:username   (public)
const getProfile = async (req, res) => {
  try {
    // Public view: never expose email or role to strangers.
    const user = await User.findOne({ username: req.params.username }).select(
      "username bio avatarUrl karma createdAt",
    );

    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user });
  } catch (err) {
    handleDbError(err, res);
  }
};

// PATCH /api/users/me   (protected)   body: { bio?, avatarUrl? }
const updateProfile = async (req, res) => {
  // WHITELIST: copy only allowed fields. Without this, a user could send
  // { "role": "admin" } and promote themselves (mass-assignment attack).
  const allowed = ["bio", "avatarUrl", "gender", "interests", "onboarded"];
  const updates = {};
  for (const field of allowed) {
    if (req.body?.[field] !== undefined) updates[field] = req.body[field];
  }

  try {
    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true, // return the UPDATED document
      runValidators: true, // enforce maxlength etc. on updates too
    });
    res.json({ user });
  } catch (err) {
    handleDbError(err, res);
  }
};

module.exports = { getProfile, updateProfile };
