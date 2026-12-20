const mongoose = require("mongoose");
const User = require("../models/User");
const Post = require("../models/Post");
const Follow = require("../models/Follow");
const PostAction = require("../models/PostAction");
const { handleDbError } = require("./authController");
const {
  LISTS,
  parsePaging,
  getProfileStats,
  listUserPosts,
  listUserComments,
  listOverview,
  listMine,
} = require("../services/profileService");

const PUBLIC_FIELDS = "username displayName bio avatarUrl bannerUrl createdAt";
const HISTORY_LIMIT = 100;
const FLAGS_LIMIT = 1000;

const findByUsername = (username) =>
  User.findOne({ username: String(username) }).select(PUBLIC_FIELDS);

// Resolves :username once for the /:username/... routes.
const loadTarget = async (req, res) => {
  const target = await findByUsername(req.params.username);
  if (!target) res.status(404).json({ message: "User not found" });
  return target;
};

// GET /api/users/:username   (public, extra info when logged in)
const getProfile = async (req, res) => {
  try {
    const target = await loadTarget(req, res);
    if (!target) return;

    const viewerId = req.user?._id;
    const [stats, isFollowing] = await Promise.all([
      getProfileStats(target._id),
      viewerId
        ? Follow.exists({ follower: viewerId, following: target._id })
        : null,
    ]);

    res.json({
      user: target,
      stats,
      isFollowing: Boolean(isFollowing),
      isOwner: Boolean(viewerId?.equals(target._id)),
    });
  } catch (err) {
    handleDbError(err, res);
  }
};

// PATCH /api/users/me   (protected)
const updateProfile = async (req, res) => {
  // whitelist: anything else (role, password, email...) is ignored
  const allowed = [
    "displayName",
    "bio",
    "avatarUrl",
    "bannerUrl",
    "gender",
    "interests",
    "onboarded",
  ];
  const updates = {};
  for (const field of allowed) {
    if (req.body?.[field] !== undefined) updates[field] = req.body[field];
  }

  try {
    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      returnDocument: "after",
      runValidators: true,
    });
    res.json({ user });
  } catch (err) {
    handleDbError(err, res);
  }
};

const makeActivityHandler = (lister) => async (req, res) => {
  try {
    const target = await loadTarget(req, res);
    if (!target) return;
    res.json(await lister(target._id, parsePaging(req.query), req.user?._id));
  } catch (err) {
    handleDbError(err, res);
  }
};

// GET /api/users/:username/overview | /posts | /comments
const getOverview = makeActivityHandler(listOverview);
const getUserPosts = makeActivityHandler(listUserPosts);
const getUserComments = makeActivityHandler(listUserComments);

// POST /api/users/:username/follow   and   DELETE (unfollow)
const setFollow = (follow) => async (req, res) => {
  try {
    const target = await loadTarget(req, res);
    if (!target) return;
    if (target._id.equals(req.user._id)) {
      return res.status(400).json({ message: "You can't follow yourself" });
    }

    const pair = { follower: req.user._id, following: target._id };
    if (follow) {
      await Follow.updateOne(pair, { $setOnInsert: pair }, { upsert: true });
    } else {
      await Follow.deleteOne(pair);
    }

    const followers = await Follow.countDocuments({ following: target._id });
    res.json({ isFollowing: follow, followers });
  } catch (err) {
    if (err.code === 11000) {
      const target = await findByUsername(req.params.username);
      const followers = target
        ? await Follow.countDocuments({ following: target._id })
        : undefined;
      return res.json({ isFollowing: true, followers }); // double click raced itself
    }
    handleDbError(err, res);
  }
};

// GET /api/users/:username/followers   and   /following   (public, extra flags when logged in)
const makeFollowListHandler = (direction) => async (req, res) => {
  try {
    const target = await loadTarget(req, res);
    if (!target) return;

    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const skip = (page - 1) * limit;

    const isFollowers = direction === "followers";
    const filter = isFollowers ? { following: target._id } : { follower: target._id };
    const populateField = isFollowers ? "follower" : "following";

    const rows = await Follow.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit + 1)
      .populate(populateField, "username displayName avatarUrl bio")
      .lean();

    const hasMore = rows.length > limit;
    const rawUsers = rows
      .slice(0, limit)
      .map((r) => r[populateField])
      .filter(Boolean);

    const viewerId = req.user?._id;
    let followingSet = new Set();
    if (viewerId && rawUsers.length > 0) {
      const viewerFollows = await Follow.find({
        follower: viewerId,
        following: { $in: rawUsers.map((u) => u._id) },
      })
        .select("following")
        .lean();
      followingSet = new Set(viewerFollows.map((f) => String(f.following)));
    }

    const users = rawUsers.map((u) => ({
      _id: u._id,
      username: u.username,
      displayName: u.displayName || "",
      avatarUrl: u.avatarUrl || "",
      bio: u.bio || "",
      isFollowing: followingSet.has(String(u._id)),
      isSelf: Boolean(viewerId?.equals(u._id)),
    }));

    res.json({ users, page, hasMore });
  } catch (err) {
    handleDbError(err, res);
  }
};

// GET /api/users/me/lists/:list   (saved, hidden, history, upvoted, downvoted)
const getMyList = async (req, res) => {
  const { list } = req.params;
  if (!LISTS[list]) return res.status(404).json({ message: "Unknown list" });

  try {
    res.json(await listMine(list, req.user._id, parsePaging(req.query)));
  } catch (err) {
    handleDbError(err, res);
  }
};

// GET /api/users/me/post-flags   -> which posts I saved / hid
const getPostFlags = async (req, res) => {
  try {
    const rows = await PostAction.find({
      user: req.user._id,
      type: { $in: ["saved", "hidden"] },
    })
      .sort({ updatedAt: -1 })
      .limit(FLAGS_LIMIT)
      .select("post type")
      .lean();

    const saved = [];
    const hidden = [];
    for (const r of rows)
      (r.type === "saved" ? saved : hidden).push(String(r.post));
    res.json({ saved, hidden });
  } catch (err) {
    handleDbError(err, res);
  }
};

const checkPost = async (req, res) => {
  const { postId } = req.params;
  if (!mongoose.isValidObjectId(postId)) {
    res.status(400).json({ message: "Invalid post id" });
    return false;
  }
  // Member 3's Post model is an empty placeholder in this branch, so there is
  // nothing to verify against and no post can exist yet. Answering 404 keeps the
  // existing contract; delete this guard once the real model lands.
  if (typeof Post.exists !== "function") {
    res.status(404).json({ message: "Post not found" });
    return false;
  }
  if (!(await Post.exists({ _id: postId }))) {
    res.status(404).json({ message: "Post not found" });
    return false;
  }
  return true;
};

// PUT / DELETE /api/users/me/saved/:postId, /me/hidden/:postId
const setPostAction = (type, on) => async (req, res) => {
  try {
    const key = { user: req.user._id, post: req.params.postId, type };
    if (on) {
      if (!(await checkPost(req, res))) return;
      await PostAction.updateOne(key, { $set: key }, { upsert: true });
    } else {
      if (!mongoose.isValidObjectId(req.params.postId)) {
        return res.status(400).json({ message: "Invalid post id" });
      }
      await PostAction.deleteOne(key);
    }
    res.json({ postId: req.params.postId, [type]: on });
  } catch (err) {
    if (err.code === 11000)
      return res.json({ postId: req.params.postId, [type]: true });
    handleDbError(err, res);
  }
};

// PUT /api/users/me/history/:postId   (called when a post page is opened)
const recordView = async (req, res) => {
  try {
    if (!(await checkPost(req, res))) return;

    const key = { user: req.user._id, post: req.params.postId, type: "viewed" };
    await PostAction.updateOne(key, { $set: key }, { upsert: true });

    // keep only the newest HISTORY_LIMIT views
    const old = await PostAction.find({ user: req.user._id, type: "viewed" })
      .sort({ updatedAt: -1 })
      .skip(HISTORY_LIMIT)
      .select("_id")
      .lean();
    if (old.length)
      await PostAction.deleteMany({ _id: { $in: old.map((o) => o._id) } });

    res.json({ recorded: true });
  } catch (err) {
    if (err.code === 11000) return res.json({ recorded: true });
    handleDbError(err, res);
  }
};

// DELETE /api/users/me/history
const clearHistory = async (req, res) => {
  try {
    const { deletedCount } = await PostAction.deleteMany({
      user: req.user._id,
      type: "viewed",
    });
    res.json({ cleared: deletedCount });
  } catch (err) {
    handleDbError(err, res);
  }
};

module.exports = {
  getProfile,
  updateProfile,
  getOverview,
  getUserPosts,
  getUserComments,
  follow: setFollow(true),
  unfollow: setFollow(false),
  getFollowers: makeFollowListHandler("followers"),
  getFollowing: makeFollowListHandler("following"),
  getMyList,
  getPostFlags,
  savePost: setPostAction("saved", true),
  unsavePost: setPostAction("saved", false),
  hidePost: setPostAction("hidden", true),
  unhidePost: setPostAction("hidden", false),
  recordView,
  clearHistory,
};
