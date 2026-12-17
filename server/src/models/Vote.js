const mongoose = require('mongoose');

const voteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
    value: { type: Number, enum: [-1, 0, 1], required: true }, // 0 = vote removed
  },
  { timestamps: true }
);

// one vote per user per post
voteSchema.index({ user: 1, post: 1 }, { unique: true });
// counting ups and downs per post for the upvote ratio
voteSchema.index({ post: 1, value: 1 });

module.exports = mongoose.model('Vote', voteSchema);
