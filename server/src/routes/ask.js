const express = require("express");
const rateLimit = require("express-rate-limit");
const { askCommunity } = require("../controllers/askController");
const { protect } = require("../middleware/auth");

const router = express.Router();

// Each question costs two AI calls: limit per user, not per IP.
const askLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  keyGenerator: (req) => String(req.user._id),
  message: { message: "Too many questions, wait a minute" },
});

router.post("/", protect, askLimiter, askCommunity);

module.exports = router;
