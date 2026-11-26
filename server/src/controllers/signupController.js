const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const EmailVerification = require("../models/EmailVerification");
const sendEmail = require("../utils/sendEmail");
const randomUsername = require("../utils/usernameGenerator");
const INTERESTS = require("../config/interests");

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_ATTEMPTS = 5;
const EMAIL_RE = /^\S+@\S+\.\S+$/;
const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

// keyed hash, so a leaked DB can't be brute-forced offline
const hashCode = (code) =>
  crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(code)
    .digest("hex");

// POST /api/auth/signup/start   { email }
const startSignup = async (req, res) => {
  const email = (req.body?.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email))
    return res.status(400).json({ message: "Enter a valid email" });

  if (await User.exists({ email })) {
    return res
      .status(409)
      .json({ message: "That email is already registered" });
  }

  const existing = await EmailVerification.findOne({ email });
  if (existing) {
    const waitMs =
      existing.lastSentAt.getTime() + RESEND_COOLDOWN_MS - Date.now();
    if (waitMs > 0) {
      return res.status(429).json({
        message: "Please wait before asking for a new code",
        retryIn: Math.ceil(waitMs / 1000),
      });
    }
  }

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");

  await EmailVerification.findOneAndUpdate(
    { email },
    {
      codeHash: hashCode(code),
      attempts: 0,
      lastSentAt: new Date(),
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    },
    { upsert: true },
  );

  await sendEmail({
    to: email,
    subject: `${code} is your verification code`,
    text: `Your code is ${code}. It expires in 10 minutes.`,
  });

  res.json({ message: "Code sent", retryIn: RESEND_COOLDOWN_MS / 1000 });
};

// POST /api/auth/signup/verify   { email, code }
const verifyCode = async (req, res) => {
  const email = (req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "");
  if (!/^\d{6}$/.test(code))
    return res.status(400).json({ message: "Enter the 6-digit code" });

  // count this try atomically, only if the code is still alive
  const record = await EmailVerification.findOneAndUpdate(
    { email, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { new: true },
  );
  if (!record) {
    return res
      .status(400)
      .json({ message: "Code expired or too many tries, request a new one" });
  }

  const ok = crypto.timingSafeEqual(
    Buffer.from(hashCode(code)),
    Buffer.from(record.codeHash),
  );
  if (!ok) {
    return res.status(400).json({
      message: "Wrong code",
      attemptsLeft: MAX_ATTEMPTS - record.attempts,
    });
  }

  await record.deleteOne();
  const signupToken = jwt.sign(
    { email, purpose: "signup" },
    process.env.JWT_SECRET,
    {
      expiresIn: "30m",
    },
  );
  res.json({ signupToken });
};

// GET /api/auth/username-available?username=...
const checkUsername = async (req, res) => {
  const username = String(req.query.username || "").trim();
  if (!USERNAME_RE.test(username)) {
    return res.json({
      available: false,
      message: "3-20 characters: letters, numbers and _",
    });
  }

  const taken = await User.exists({ username });
  res.json({
    available: !taken,
    message: taken
      ? "That username is already taken"
      : "Great name! It's not taken so it's all yours",
  });
};

// GET /api/auth/username-suggestion
const suggestUsername = async (req, res) => {
  for (let i = 0; i < 5; i++) {
    const username = randomUsername();
    if (!(await User.exists({ username }))) return res.json({ username });
  }
  res.status(503).json({ message: "Could not find a free name, try again" });
};

// GET /api/auth/interests
const getInterests = (req, res) => res.json({ interests: INTERESTS });

module.exports = {
  startSignup,
  verifyCode,
  checkUsername,
  suggestUsername,
  getInterests,
};
