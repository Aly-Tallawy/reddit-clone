const mongoose = require('mongoose');

const postSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [300, 'Title can be at most 300 characters'],
    },
    body: {
      type: String,
      trim: true,
      maxlength: [40000, 'Body can be at most 40000 characters'],
      default: '',
    },

    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', required: true },

    score: { type: Number, default: 0 },

    summary: { type: String, default: '' },
    summaryHash: { type: String, default: '' },

    edited: { type: Boolean, default: false },
  },
  { timestamps: true }
);

postSchema.index({ createdAt: -1, _id: -1 });
postSchema.index({ score: -1, createdAt: -1, _id: -1 });
postSchema.index({ community: 1, createdAt: -1, _id: -1 });
postSchema.index({ community: 1, score: -1, createdAt: -1, _id: -1 });

postSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.__v;
    delete ret.summaryHash;
    return ret;
  },
});

module.exports = mongoose.model('Post', postSchema);
