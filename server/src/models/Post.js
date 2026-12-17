const mongoose = require("mongoose");

const URL_PATTERN = /^https?:\/\/\S+$/i;

const postSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: {
        values: ["text", "link", "media"],
        message: "Post type must be text, link or media",
      },
      default: "text",
    },
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: [300, "Title can be at most 300 characters"],
    },
    body: {
      type: String,
      trim: true,
      maxlength: [40000, "Body can be at most 40000 characters"],
      default: "",
    },
    url: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator: (value) => value === "" || URL_PATTERN.test(value),
        message: "Enter a valid link starting with http:// or https://",
      },
    },

    // Images & Video posts: 1-10 images or 1 video, stored on Cloudinary
    // (the controller checks the files really are ours before saving)
    media: {
      type: [
        {
          _id: false,
          kind: { type: String, enum: ["image", "video"], required: true },
          url: { type: String, required: true },
          publicId: { type: String, required: true },
          width: Number,
          height: Number,
        },
      ],
      default: [],
    },

    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    community: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Community",
      required: true,
    },

    score: { type: Number, default: 0 },

    summary: { type: String, default: "" },
    summaryHash: { type: String, default: "" },
    // active = visible; removed = hidden by a moderator; deleted = reserved for a soft delete
    status: {
      type: String,
      enum: {
        values: ["active", "deleted", "removed"],
        message: "Status must be active, deleted or removed",
      },
      default: "active",
    },

    edited: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Each type keeps only its own content
postSchema.pre("validate", function () {
  if (this.type === "link") {
    this.body = "";
    this.media = [];
    if (!this.url) this.invalidate("url", "A link post needs a URL");
  } else if (this.type === "media") {
    this.url = "";
    if (this.media.length === 0)
      this.invalidate("media", "Add at least one image or a video");
  } else {
    this.url = "";
    this.media = [];
  }
});

postSchema.index({ createdAt: -1, _id: -1 });
postSchema.index({ score: -1, createdAt: -1, _id: -1 });
postSchema.index({ community: 1, createdAt: -1, _id: -1 });
postSchema.index({ community: 1, score: -1, createdAt: -1, _id: -1 });

postSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.__v;
    delete ret.summaryHash;
    return ret;
  },
});

module.exports = mongoose.model("Post", postSchema);
