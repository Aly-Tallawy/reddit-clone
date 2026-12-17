const mongoose = require("mongoose");

const followSchema = new mongoose.Schema(
  {
    follower: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    following: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true },
);

// one follow per pair; also makes "who do I follow" fast
followSchema.index({ follower: 1, following: 1 }, { unique: true });
// makes "how many followers does X have" fast
followSchema.index({ following: 1 });

module.exports = mongoose.model("Follow", followSchema);
