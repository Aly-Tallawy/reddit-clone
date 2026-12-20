const Community = require("../models/Community");
const Membership = require("../models/Membership");
const User = require("../models/User");
const Post = require("../models/Post");
const Comment = require("../models/Comment");
const mongoose = require("mongoose");
const { handleDbError } = require("./authController");
const {
  UPLOAD_KINDS,
  isOurMedia,
  destroyMedia,
} = require("../services/mediaService");

// The two pictures a moderator can set, and the upload kind each one must come from.
const IMAGE_SLOTS = { icon: "community-icon", banner: "community-banner" };

// POST /api/communities   (login required)   body: { name, description }
const createCommunity = async (req, res) => {
  // req.body is the filled form the website sent.
  const { name, description = "", topic = "", isMature = false } = req.body || {};
  const topics = Community.schema.path("topic").enumValues.filter(Boolean);

  // 1. Check the form: only plain text is accepted.
  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ message: "Name is required" });
  }
  if (typeof description !== "string") {
    return res.status(400).json({ message: "Description must be text" });
  }
  if (!description.trim()) {
    return res.status(400).json({ message: "Description is required" });
  }
  if (typeof topic !== "string" || !topics.includes(topic)) {
    return res.status(400).json({ message: "Pick a topic from the list" });
  }
  if (typeof isMature !== "boolean") {
    return res.status(400).json({ message: "Mature must be true or false" });
  }
  // 2. Register the club. The model checks the name and description rules.
  let community;
  try {
    community = await Community.create({
      name,
      description,
      topic,
      isMature,
      creator: req.user._id, // set by protect, never taken from the form
      memberCount: 1, // the founder is the first member
    });
  } catch (err) {
    // 11000 = the database says this name already exists.
    if (err.code === 11000) {
      return res
        .status(409)
        .json({ message: `A community named r/${name.trim()} already exists` });
    }
    return handleDbError(err, res); // broken rules become a 400 message
  }

  // 3. Give the founder a moderator membership card.
  try {
    await Membership.create({
      user: req.user._id,
      community: community._id,
      role: "moderator",
    });
  } catch (err) {
    // Tear up the registration, so no club is left without a moderator.
    console.error(err);
    await community.deleteOne();
    return res.status(500).json({ message: "Server error" });
  }

  // 4. Hand back the new club. 201 means "created".
  res.status(201).json({ community });
};
// Finds a community by name, ignoring upper and lower case.
const findByName = (name) =>
  Community.findOne({ nameLower: name.toLowerCase() });

// This user's membership card in this community, or null if there is none.
const getMembership = (userId, communityId) =>
  Membership.findOne({ user: userId, community: communityId });

// Is this user the moderator of this community?
// Always read from the database, never from anything the request sent.
const isModerator = async (userId, communityId) => {
  if (!userId || !communityId) return false;
  const membership = await getMembership(userId, communityId);
  return membership?.role === "moderator";
};

// GET /api/communities/:name   (login optional)
const getCommunity = async (req, res) => {
  try {
    const community = await findByName(req.params.name);
    if (!community) {
      return res.status(404).json({ message: "Community not found" });
    }

    // The creator is the owner. Fetch only the username.
    const creator = await User.findById(community.creator).select("username");

    // Every moderator, for the public "Moderators" card (Reddit shows them to everyone).
    // Uses the { community: 1 } index, then keeps only the moderators.
    const modCards = await Membership.find({
      community: community._id,
      role: "moderator",
    })
      .sort({ createdAt: 1 })
      .populate("user", "username");
    const moderators = modCards
      .filter((m) => m.user) // skip a card whose user was deleted
      .map((m) => m.user.username)
      // the owner first, then the others in the order they became members
      .sort((a, b) =>
        a === creator?.username ? -1 : b === creator?.username ? 1 : 0,
      );

    // req.user exists only when the visitor is logged in.
    const membership = req.user
      ? await getMembership(req.user._id, community._id)
      : null;

    res.json({
      community,
      moderator: creator ? creator.username : null, // the owner
      moderators,
      isMember: Boolean(membership),
      isModerator: membership?.role === "moderator",
      // The owner is the one who made it. Only the owner can demote a moderator.
      isCreator: req.user
        ? String(community.creator) === String(req.user._id)
        : false,
    });
  } catch (err) {
    handleDbError(err, res);
  }
};
// GET /api/communities/mine   (login required)
const getMyCommunities = async (req, res) => {
  try {
    // All my cards. populate swaps each community id for the full community.
    const memberships = await Membership.find({ user: req.user._id }).populate(
      "community",
    );

    const communities = memberships
      .filter((m) => m.community) // skip a card whose community is gone
      .map((m) => ({ ...m.community.toJSON(), role: m.role }));

    res.json({ communities });
  } catch (err) {
    handleDbError(err, res);
  }
};

// POST /api/communities/:name/join   (login required)
const joinCommunity = async (req, res) => {
  try {
    const community = await findByName(req.params.name);
    if (!community) {
      return res.status(404).json({ message: "Community not found" });
    }

    // The unique (user, community) index blocks a second card.
    try {
      await Membership.create({
        user: req.user._id,
        community: community._id,
        role: "member",
      });
    } catch (err) {
      if (err.code === 11000) {
        return res
          .status(409)
          .json({ message: "You are already a member of this community" });
      }
      throw err; // a real problem: let the catch below answer
    }

    // $inc adds 1 inside the database itself, so two people joining at the
    // same moment still give the right number.
    const updated = await Community.findByIdAndUpdate(
      community._id,
      { $inc: { memberCount: 1 } },
      { returnDocument: "after" }, // give me the community AFTER the change
    );

    res.json({ community: updated, isMember: true });
  } catch (err) {
    handleDbError(err, res);
  }
};

// POST /api/communities/:name/leave   (login required)
const leaveCommunity = async (req, res) => {
  try {
    const community = await findByName(req.params.name);
    if (!community) {
      return res.status(404).json({ message: "Community not found" });
    }

    const membership = await getMembership(req.user._id, community._id);
    if (!membership) {
      return res
        .status(409)
        .json({ message: "You are not a member of this community" });
    }
    // The owner can never leave, so a community always has someone in charge.
    if (String(community.creator) === String(req.user._id)) {
      return res
        .status(403)
        .json({ message: "The owner cannot leave the community" });
    }
    // A promoted moderator may leave, but only while another one stays behind.
    if (membership.role === "moderator") {
      const moderators = await Membership.countDocuments({
        community: community._id,
        role: "moderator",
      });
      if (moderators <= 1) {
        return res
          .status(403)
          .json({ message: "The last moderator cannot leave the community" });
      }
    }

    // deletedCount is 0 if the card was already gone (two clicks at once),
    // and then we must NOT subtract twice.
    const result = await Membership.deleteOne({ _id: membership._id });
    if (result.deletedCount === 0) {
      return res
        .status(409)
        .json({ message: "You are not a member of this community" });
    }

    const updated = await Community.findByIdAndUpdate(
      community._id,
      { $inc: { memberCount: -1 } },
      { returnDocument: "after" },
    );

    res.json({ community: updated, isMember: false });
  } catch (err) {
    handleDbError(err, res);
  }
};

// DELETE /api/communities/:name/posts/:postId   (login required, moderator only)
const removePost = async (req, res) => {
  try {
    const community = await findByName(req.params.name);
    if (!community) {
      return res.status(404).json({ message: "Community not found" });
    }

    // Permission is checked before anything else, so a stranger learns nothing
    // about which posts exist.
    if (!(await isModerator(req.user._id, community._id))) {
      return res.status(403).json({ message: "Only the moderator can do this" });
    }

    if (!mongoose.isValidObjectId(req.params.postId)) {
      return res.status(400).json({ message: "Invalid post id" });
    }

    const post = await Post.findById(req.params.postId).select("community status");

    // A post belonging to another community must not be touchable from here.
    if (!post || !post.community.equals(community._id)) {
      return res.status(404).json({ message: "Post not found in this community" });
    }
    if (post.status === "removed") {
      return res.status(409).json({ message: "This post is already removed" });
    }

    // Soft removal: the post stays, it is only marked and hidden from lists.
    const updated = await Post.findByIdAndUpdate(
      post._id,
      { $set: { status: "removed" } },
      { returnDocument: "after" },
    ).select("status");

    res.json({ message: "Post removed", postId: post._id, status: updated.status });
  } catch (err) {
    handleDbError(err, res);
  }
};

// DELETE /api/communities/:name/comments/:commentId   (login required, moderator only)
const removeComment = async (req, res) => {
  try {
    const community = await findByName(req.params.name);
    if (!community) {
      return res.status(404).json({ message: "Community not found" });
    }

    if (!(await isModerator(req.user._id, community._id))) {
      return res.status(403).json({ message: "Only the moderator can do this" });
    }

    if (!mongoose.isValidObjectId(req.params.commentId)) {
      return res.status(400).json({ message: "Invalid comment id" });
    }

    const comment = await Comment.findById(req.params.commentId).select(
      "postId status",
    );
    if (!comment) {
      return res.status(404).json({ message: "Comment not found in this community" });
    }

    // A comment belongs to a post, and that post belongs to a community.
    const post = await Post.findById(comment.postId).select("community");
    if (!post || !post.community.equals(community._id)) {
      return res.status(404).json({ message: "Comment not found in this community" });
    }

    if (comment.status === "removed") {
      return res.status(409).json({ message: "This comment is already removed" });
    }

    // Soft removal: the comment stays so its replies keep their place.
    const updated = await Comment.findByIdAndUpdate(
      comment._id,
      { $set: { status: "removed" } },
      { returnDocument: "after" },
    ).select("status");

    res.json({
      message: "Comment removed",
      commentId: comment._id,
      status: updated.status,
    });
  } catch (err) {
    handleDbError(err, res);
  }
};

// PATCH /api/communities/:name   (login required, moderator only)
const updateCommunity = async (req, res) => {
  try {
    const community = await findByName(req.params.name);
    if (!community) {
      return res.status(404).json({ message: "Community not found" });
    }

    if (!(await isModerator(req.user._id, community._id))) {
      return res.status(403).json({ message: "Only the moderator can do this" });
    }

    const { description, themeColor, topic, isMature, rules } = req.body || {};

    // Logo and banner: { url, publicId } from our own Cloudinary upload, or null to remove.
    const replaced = []; // old Cloudinary files to delete after a successful save
    for (const [field, kind] of Object.entries(IMAGE_SLOTS)) {
      const value = req.body?.[field];
      if (value === undefined) continue; // not being changed
      if (
        value !== null &&
        !isOurMedia(value, "image", UPLOAD_KINDS[kind].folder)
      ) {
        return res
          .status(400)
          .json({ message: "The image must be uploaded through this site" });
      }
      const oldId = community[`${field}PublicId`];
      const newId = value ? value.publicId : "";
      if (oldId && oldId !== newId) replaced.push(oldId);
      community[`${field}Url`] = value ? value.url : "";
      community[`${field}PublicId`] = newId;
    }

    // Rules: the whole new list replaces the old one, [{ title, description }].
    if (rules !== undefined) {
      if (
        !Array.isArray(rules) ||
        !rules.every(
          (r) =>
            r &&
            typeof r.title === "string" &&
            (r.description === undefined || typeof r.description === "string"),
        )
      ) {
        return res
          .status(400)
          .json({ message: "Rules must be a list of { title, description }" });
      }
      // Only the two known fields are kept; the model checks the lengths.
      community.rules = rules.map((r) => ({
        title: r.title,
        description: r.description || "",
      }));
    }

    // The name is fixed for ever, so it is never read from the body.
    if (description !== undefined) {
      if (typeof description !== "string") {
        return res.status(400).json({ message: "Description must be text" });
      }
      community.description = description;
    }
    if (topic !== undefined) {
      if (typeof topic !== "string") {
        return res.status(400).json({ message: "Topic must be text" });
      }
      community.topic = topic;
    }
    if (isMature !== undefined) {
      if (typeof isMature !== "boolean") {
        return res.status(400).json({ message: "Mature must be true or false" });
      }
      community.isMature = isMature;
    }
    if (themeColor !== undefined) {
      if (typeof themeColor !== "string") {
        return res.status(400).json({ message: "Colour must be text" });
      }
      community.themeColor = themeColor.trim();
    }

    await community.save(); // the model checks the rules

    // Best effort and not awaited: a failed clean-up never blocks the answer.
    destroyMedia(replaced.map((publicId) => ({ publicId, kind: "image" })));

    res.json({ community });
  } catch (err) {
    handleDbError(err, res);
  }
};

// GET /api/communities/:name/members   (login required, moderator only)
const getMembers = async (req, res) => {
  try {
    const community = await findByName(req.params.name);
    if (!community) {
      return res.status(404).json({ message: "Community not found" });
    }

    if (!(await isModerator(req.user._id, community._id))) {
      return res.status(403).json({ message: "Only the moderator can do this" });
    }

    // populate swaps each user id for the user, and the second argument
    // keeps only the username, so no email or password hash can leak out.
    const memberships = await Membership.find({
      community: community._id,
    }).populate("user", "username");

    const members = memberships
      .filter((m) => m.user) // skip a card whose user was deleted
      .map((m) => ({
        username: m.user.username,
        role: m.role,
        joinedAt: m.createdAt,
        isCreator: String(m.user._id) === String(community.creator),
      }));

    // Owner first, then the other moderators, then the oldest members.
    members.sort((a, b) => {
      if (a.isCreator !== b.isCreator) return a.isCreator ? -1 : 1;
      if (a.role !== b.role) return a.role === "moderator" ? -1 : 1;
      return new Date(a.joinedAt) - new Date(b.joinedAt);
    });

    res.json({ members });
  } catch (err) {
    handleDbError(err, res);
  }
};

// PATCH /api/communities/:name/members/:username   (login required)
// Any moderator can promote a member. Only the owner can demote a moderator.
const setMemberRole = async (req, res) => {
  try {
    const community = await findByName(req.params.name);
    if (!community) {
      return res.status(404).json({ message: "Community not found" });
    }

    // Check the caller BEFORE anything else, so a stranger cannot use this
    // address to find out who is inside the community.
    if (!(await isModerator(req.user._id, community._id))) {
      return res.status(403).json({ message: "Only the moderator can do this" });
    }

    const { role } = req.body || {};
    if (role !== "member" && role !== "moderator") {
      return res
        .status(400)
        .json({ message: "Role must be member or moderator" });
    }

    const target = await User.findOne({
      username: req.params.username,
    }).select("_id");

    // The same answer whether the person does not exist at all or is simply
    // not inside, so this cannot be used to discover which usernames are taken.
    const membership = target
      ? await getMembership(target._id, community._id)
      : null;
    if (!membership) {
      return res
        .status(404)
        .json({ message: "That user is not a member of this community" });
    }

    const targetIsOwner = String(target._id) === String(community.creator);
    const callerIsOwner = String(req.user._id) === String(community.creator);

    if (role === "member") {
      if (targetIsOwner) {
        return res
          .status(403)
          .json({ message: "The owner cannot be removed as moderator" });
      }
      // Without this, two moderators could demote each other in a loop.
      if (!callerIsOwner) {
        return res
          .status(403)
          .json({ message: "Only the owner can remove a moderator" });
      }
    }

    if (membership.role === role) {
      return res.status(409).json({ message: `That user is already a ${role}` });
    }

    membership.role = role;
    await membership.save(); // the model checks that the role is allowed

    res.json({ username: req.params.username, role });
  } catch (err) {
    handleDbError(err, res);
  }
};

module.exports = {
  createCommunity,
  getCommunity,
  getMyCommunities,
  joinCommunity,
  leaveCommunity,
  updateCommunity,
  removePost,
  removeComment,
  getMembers,
  setMemberRole,
  findByName,
  isModerator,
  getMembership,
};