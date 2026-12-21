const mongoose = require("mongoose");

const commentSchema = new mongoose.Schema(
  {
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Post",
      required: true,
    },

    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    content: {
      type: String,
      default: "",
      required: function () { return !(this instanceof mongoose.Query) && !this.image; },
      trim: true,
    },

    image: {
      type: new mongoose.Schema({
        kind: { type: String, enum: ["image"], required: true },
        url: { type: String, required: true },
        publicId: { type: String, required: true },
        width: { type: Number, min: 1 },
        height: { type: Number, min: 1 },
      }, { _id: false }),
    },

    editedAt: { type: Date, default: null },

    parentCommentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Comment",
      default: null,
    },

    status: {
      type: String,
      enum: ["active", "deleted", "removed"],
      default: "active",
      required: true,
    }
  },
  { timestamps: true }
);

// Resolve old records before Mongoose applies the active default.
function normalizeStatus(record) {
  record.status ??= record.isDeleted ? "deleted" : "active";
  delete record.isDeleted;
}

commentSchema.pre("init", normalizeStatus);

// Recheck visibility at write time in case a moderator removed the comment.
commentSchema.statics.activeFilter = function (id) {
  return { _id: id, ...this.activeStatusFilter() };
};

commentSchema.statics.activeStatusFilter = function () {
  return {
    $or: [
      { status: "active" },
      { status: null, isDeleted: { $ne: true } },
    ],
  };
};

function publicComment(record) {
  normalizeStatus(record);
  if (record.status !== "active") {
    delete record.image;
    record.authorId = null;
    record.content = record.status === "removed" ? "[removed by moderator]" : "[deleted]";
  }
  return record;
}

// Lean queries skip both init middleware and JSON transforms.
commentSchema.statics.publicComment = publicComment;
commentSchema.set("toJSON", { transform: (_, record) => publicComment(record) });

module.exports = mongoose.model("Comment", commentSchema);
