const mongoose = require("mongoose");

// One membership = "this user belongs to this community" .
const membershipSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId, // stores a user's id
      ref: "User",
      required: true,
    },
    community: {
      type: mongoose.Schema.Types.ObjectId, // stores a community's id
      ref: "Community",
      required: true,
    },
    role: {
      type: String,
      enum: {
        values: ["member", "moderator"],
        message: "Role must be member or moderator",
      },
      default: "member",
    },
  },
  { timestamps: true }, // when they joined
);
// The same user cannot join the same community twice.
// Because user comes first, this index also makes "my communities" fast.
membershipSchema.index({ user: 1, community: 1 }, { unique: true });
// Makes "who is in this community" fast.
membershipSchema.index({ community: 1 });
// Hide Mongoose's internal field whenever a membership is sent as JSON.
membershipSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Membership", membershipSchema);
