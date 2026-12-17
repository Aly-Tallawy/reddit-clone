const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const INTERESTS = require("../config/interests");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, "Username is required"],
      unique: true, // creates a DB index
      trim: true,
      minlength: 3,
      maxlength: 20,
      match: [/^[a-zA-Z0-9_]+$/, "Letters, numbers and underscores only"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true, // "A@B.com" and "a@b.com" are the same
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Invalid email"],
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 6,
      select: false, // never returned unless asked for
    },
    displayName: { type: String, trim: true, maxlength: 30, default: "" },
    bio: { type: String, maxlength: 300, default: "" },
    avatarUrl: {
      type: String,
      trim: true,
      default: "",
      match: [/^(https?:\/\/\S+)?$/, "Avatar must be an http(s) link"],
    },
    bannerUrl: {
      type: String,
      trim: true,
      default: "",
      match: [/^(https?:\/\/\S+)?$/, "Banner must be an http(s) link"],
    },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    passwordChangedAt: { type: Date, select: false },
    passwordResetToken: {
      type: String,
      select: false,
      index: true,
      sparse: true,
    },
    passwordResetExpires: { type: Date, select: false },
    gender: {
      type: String,
      enum: ["", "woman", "man", "non-binary", "prefer-not-to-say"],
      default: "",
    },
    interests: {
      type: [{ type: String, enum: INTERESTS }],
      default: [],
      validate: {
        validator: (arr) =>
          arr.length === 0 ||
          (arr.length >= 5 && new Set(arr).size === arr.length),
        message: "Pick at least 5 different interests",
      },
    },
    onboarded: { type: Boolean, default: false },
    karma: { type: Number, default: 0 }, // sum of votes on this user's posts
  },
  { timestamps: true }, // adds createdAt, updatedAt
);

// Runs before every save. Hash only if the password changed.
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  this.password = await bcrypt.hash(this.password, 10);

  // On a password CHANGE (not on registration), record when it happened.
  // Minus 1 second: the new JWT we might issue right after has an "iat"
  // rounded to whole seconds, and it must not count as "older" than this.
  if (!this.isNew) this.passwordChangedAt = new Date(Date.now() - 1000);
});

// Used at login: compare plain text against the stored hash.
userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

// Remove sensitive/internal fields whenever a user is sent as JSON.
userSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.passwordResetToken;
    delete ret.passwordResetExpires;
    delete ret.passwordChangedAt;
    delete ret.__v;
    return ret;
  },
});

// Creates the one-time reset token.
// Returns the RAW token (for the email link); stores only its SHA-256 hash.
userSchema.methods.createPasswordResetToken = function () {
  const rawToken = crypto.randomBytes(32).toString("hex"); // 64 hex chars

  this.passwordResetToken = crypto
    .createHash("sha256")
    .update(rawToken)
    .digest("hex");
  this.passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  return rawToken;
};

// True if the password changed AFTER this JWT was issued.
// jwtIat is in SECONDS (JWT standard); getTime() is in milliseconds.
userSchema.methods.changedPasswordAfter = function (jwtIat) {
  if (!this.passwordChangedAt) return false;
  return jwtIat * 1000 < this.passwordChangedAt.getTime();
};

module.exports = mongoose.model("User", userSchema);
