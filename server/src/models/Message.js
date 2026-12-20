const mongoose = require("mongoose");

const mediaSubSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ["image", "video", "audio"], required: true },
    url: { type: String, required: true },
    mimeType: { type: String, default: "" },
    size: { type: Number, default: 0 },
    duration: { type: Number }, // seconds (for voice notes / videos)
  },
  { _id: false },
);

const messageSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    content: {
      type: String,
      trim: true,
      default: "",
      maxlength: [2000, "Message can be at most 2000 characters"],
    },
    media: {
      type: mediaSubSchema,
      default: undefined,
    },
  },
  { timestamps: true },
);

messageSchema.pre("validate", function () {
  if (!this.content && !this.media?.url) {
    this.invalidate("content", "Message cannot be empty");
  }
});

messageSchema.index({ conversation: 1, createdAt: -1, _id: -1 });

messageSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Message", messageSchema);
