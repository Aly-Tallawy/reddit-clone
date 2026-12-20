const mongoose = require("mongoose");

// One row per (user, game): that user's best score in that game.
// Example: { user: <alice>, game: "quick-click", best: 241 }
const gameScoreSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    game: { type: String, required: true },
    best: { type: Number, required: true },
  },
  { timestamps: true }, // updatedAt = when the best score was last improved
);

// A user has at most one row per game (also makes the upsert safe).
gameScoreSchema.index({ user: 1, game: 1 }, { unique: true });
// Leaderboard query: all rows of one game, sorted by score.
gameScoreSchema.index({ game: 1, best: 1 });

module.exports = mongoose.model("GameScore", gameScoreSchema);
