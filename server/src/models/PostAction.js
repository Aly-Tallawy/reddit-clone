const mongoose = require("mongoose");

// One row = "this user saved / hid / viewed this post".
const postActionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    post: { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true },
    type: { type: String, enum: ["saved", "hidden", "viewed"], required: true },
  },
  { timestamps: true },
);

postActionSchema.index({ user: 1, type: 1, post: 1 }, { unique: true });
postActionSchema.index({ user: 1, type: 1, updatedAt: -1 });

module.exports = mongoose.model("PostAction", postActionSchema);
