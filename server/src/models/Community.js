const mongoose = require("mongoose");

// Names the website already uses in its addresses, so no community may take them.
// The subjects a community can be filed under, as on Reddit.
const TOPICS = [
  "Anime & Cosplay",
  "Art",
  "Business & Finance",
  "Collectibles & Other Hobbies",
  "Education & Career",
  "Fashion & Beauty",
  "Food & Drinks",
  "Games",
  "Health",
  "Home & Garden",
  "Humanities & Law",
  "Identity & Relationships",
  "Internet Culture",
  "Movies & TV",
  "Music",
  "Nature & Outdoors",
  "News & Politics",
  "Places & Travel",
  "Pop Culture",
  "Q&As & Stories",
  "Reading & Writing",
  "Sciences",
  "Spooky",
  "Sports",
  "Technology",
  "Vehicles",
  "Wellness",
  "Adult Content",
  "Mature Topics",
];

const RESERVED_NAMES = [
  "mine",
  "new",
  "all",
  "popular",
  "search",
  "submit",
  "admin",
];

// One rule of the community, like Reddit's "1. Respect others and be civil".
// _id: false because a rule is only ever handled as part of the whole list.
const ruleSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "A rule needs a title"],
      trim: true,
      maxlength: [100, "A rule title must be at most 100 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, "A rule description must be at most 500 characters"],
      default: "",
    },
  },
  { _id: false },
);

// The shape of one community (like a blank registration form for a club).
const communitySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true, // cuts spaces at both ends
      minlength: [3, "Name must be at least 3 characters"],
      maxlength: [21, "Name must be at most 21 characters"],
      match: [/^[A-Za-z0-9_]+$/, "Letters, numbers and underscores only"],
      immutable: true, // cannot change after creation
      validate: {
        validator: (value) => !RESERVED_NAMES.includes(value.toLowerCase()),
        message: "That name is reserved",
      },
    },
    nameLower: {
      type: String,
      required: true,
      unique: true, // creates a DB index: no two the same
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, "Description must be at most 500 characters"],
      default: "",
    },
    creator: {
      type: mongoose.Schema.Types.ObjectId, // stores a user's id
      ref: "User", // says which model that id belongs to
      required: true,
    },
    topic: {
      type: String,
      default: "",
      // "" is allowed so communities made before topics existed can still be saved.
      enum: { values: ["", ...TOPICS], message: "Pick a topic from the list" },
    },
    isMature: { type: Boolean, default: false },
    themeColor: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: (value) => value === "" || /^#[0-9A-Fa-f]{6}$/.test(value),
        message: "Colour must be a hex value like #FF4500",
      },
    },
    memberCount: { type: Number, default: 0, min: 0 },
    // Logo and banner, uploaded to Cloudinary. "" means none.
    // The publicId is Cloudinary's name for the file, kept so an old file can be deleted.
    iconUrl: { type: String, default: "" },
    iconPublicId: { type: String, default: "" },
    bannerUrl: { type: String, default: "" },
    bannerPublicId: { type: String, default: "" },
    // The community's rules, in order. No limit on how many.
    rules: { type: [ruleSchema], default: [] },
  },
  { timestamps: true }, // adds createdAt, updatedAt
);

// Runs before the rules are checked: make the lowercase twin of the name.
communitySchema.pre("validate", function () {
  if (this.name) this.nameLower = this.name.toLowerCase();
});

// Hide Mongoose's internal field whenever a community is sent as JSON.
communitySchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.__v;
    delete ret.iconPublicId; // only the server needs these
    delete ret.bannerPublicId;
    return ret;
  },
});

module.exports = mongoose.model("Community", communitySchema);