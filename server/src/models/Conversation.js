const mongoose = require("mongoose");

const conversationSchema = new mongoose.Schema(
  {
    participants: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length === 2,
        message: "A conversation must have exactly two participants",
      },
    },
    // Sorted "<smallerId>:<largerId>" guarantees at most ONE chat per pair of users,
    // even if both users click "Chat" at the exact same millisecond.
    participantsKey: {
      type: String,
      required: true,
      unique: true,
    },
    lastMessageText: { type: String, default: "", maxlength: 160 },
    lastMessageSender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    lastMessageAt: { type: Date, default: Date.now },
    unreadCounts: {
      type: Map,
      of: Number,
      default: () => new Map(),
    },
    lastReadAt: {
      type: Map,
      of: Date,
      default: () => new Map(),
    },
  },
  { timestamps: true },
);

conversationSchema.index({ participants: 1, lastMessageAt: -1 });

conversationSchema.statics.makeKey = (idA, idB) =>
  [String(idA), String(idB)].sort().join(":");

conversationSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Conversation", conversationSchema);
