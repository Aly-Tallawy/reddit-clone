const Community = require("../models/Community");
const Membership = require("../models/Membership");
const User = require("../models/User");
const { handleDbError } = require("./authController");

// POST /api/communities   (login required)   body: { name, description }
const createCommunity = async (req, res) => {
  // req.body is the filled form the website sent.
  const { name, description = "" } = req.body || {};

  // 1. Check the form: only plain text is accepted.
  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ message: "Name is required" });
  }
  if (typeof description !== "string") {
    return res.status(400).json({ message: "Description must be text" });
  }
  // 2. Register the club. The model checks the name and description rules.
  let community;
  try {
    community = await Community.create({
      name,
      description,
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

// GET /api/communities/:name   (login optional)
const getCommunity = async (req, res) => {
  try {
    const community = await findByName(req.params.name);
    if (!community) {
      return res.status(404).json({ message: "Community not found" });
    }

    // The creator is the moderator. Fetch only the username.
    const creator = await User.findById(community.creator).select("username");

    // req.user exists only when the visitor is logged in.
    const membership = req.user
      ? await getMembership(req.user._id, community._id)
      : null;

    res.json({
      community,
      moderator: creator ? creator.username : null,
      isMember: Boolean(membership),
      isModerator: membership?.role === "moderator",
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
    if (membership.role === "moderator") {
      return res
        .status(403)
        .json({ message: "The moderator cannot leave the community" });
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

module.exports = {
  createCommunity,
  getCommunity,
  getMyCommunities,
  joinCommunity,
  leaveCommunity,
  findByName,
  getMembership,
};
