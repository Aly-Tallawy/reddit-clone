const express = require("express");
const rateLimit = require("express-rate-limit");
const { submitScore, getLeaderboard } = require("../controllers/gameController");
const { protect, optionalAuth } = require("../middleware/auth");

const router = express.Router();

// A round takes a few seconds at least; 60 scores a minute is plenty.
const scoreLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  message: { message: "Too many scores, slow down a little" },
});

router.get("/:game/leaderboard", optionalAuth, getLeaderboard);
router.post("/:game/score", protect, scoreLimiter, submitScore);

module.exports = router;
