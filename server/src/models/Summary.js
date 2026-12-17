const mongoose = require('mongoose');

// one cached AI summary per post and language
const summarySchema = new mongoose.Schema(
  {
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
    lang: { type: String, enum: ['en', 'ar'], required: true },
    hash: { type: String, required: true }, // sha256 of the text that was summarized
    text: { type: String, required: true },
  },
  { timestamps: true }
);

summarySchema.index({ post: 1, lang: 1 }, { unique: true });

module.exports = mongoose.model('Summary', summarySchema);
