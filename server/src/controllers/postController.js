const mongoose = require("mongoose");
const Post = require("../models/Post");
const Vote = require("../models/Vote");
const Comment = require("../models/Comment");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const PostAction = require("../models/PostAction");
const { attachMyVotes } = require("../services/voteService");
const { handleDbError } = require("./authController");

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 25;
const SEARCH_LIMIT = 8;

// Community field that stores its moderator
const MODERATOR_FIELD = "creator";

const AUTHOR_FIELDS = "username avatarUrl";
const COMMUNITY_FIELDS = `name ${MODERATOR_FIELD}`;

// _id is the last tie-breaker so pages never overlap or skip posts
const SORTS = {
  new: { createdAt: -1, _id: -1 },
  top: { score: -1, createdAt: -1, _id: -1 },
};

// Community search: case-insensitive, ignores spaces, "_" and "-" (so "web dev" finds r/web_dev)
const SEPARATORS = /[\s_-]+/g;
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalize = (text) => text.toLowerCase().replace(SEPARATORS, "");

// By nameLower first; the exact name (any case) covers communities saved without nameLower
const findCommunityByName = (name) => {
  const lower = String(name).trim().toLowerCase();
  return Community.findOne({
    $or: [
      { nameLower: lower },
      { name: { $regex: `^${escapeRegex(lower)}$`, $options: "i" } },
    ],
  }).select("_id name");
};

// The picked community's id when there is one, otherwise its typed name
const findCommunityForPost = ({ communityId, community }) =>
  isValidId(communityId)
    ? Community.findById(communityId).select("_id name")
    : findCommunityByName(community);

const isValidId = (id) => mongoose.isObjectIdOrHexString(id);

// Adds joined: true/false to each post (is the reader a member of its community?)
const attachJoined = async (posts, userId) => {
  const communityId = (p) => String(p.community?._id ?? p.community);
  if (!userId) return posts.map((p) => ({ ...p, joined: false }));

  const memberships = await Membership.find({
    user: userId,
    community: { $in: [...new Set(posts.map(communityId))] },
  })
    .select("community")
    .lean();
  const joinedIds = new Set(memberships.map((m) => String(m.community)));
  const isCreator = (p) =>
    String(p.community?.[MODERATOR_FIELD]) === String(userId);
  return posts.map((p) => ({
    ...p,
    joined: joinedIds.has(communityId(p)) || isCreator(p),
  }));
};

const withReaderInfo = async (posts, userId) =>
  attachJoined(await attachMyVotes(posts, userId), userId);

// GET /api/posts?sort=new|top&page=1&limit=10&community=<name>
const listPosts = async (req, res) => {
  const sort = SORTS[req.query.sort] ? req.query.sort : "new";
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(
    Math.max(parseInt(req.query.limit, 10) || DEFAULT_LIMIT, 1),
    MAX_LIMIT,
  );

  try {
    const filter = {};
    if (req.query.community) {
      const community = await findCommunityByName(req.query.community);
      if (!community)
        return res.status(404).json({ message: "Community not found" });
      filter.community = community._id;
    }

    const docs = await Post.find(filter)
      .sort(SORTS[sort])
      .skip((page - 1) * limit)
      .limit(limit + 1) // one extra post tells us whether another page exists
      .select("-summaryHash -__v")
      .populate("author", AUTHOR_FIELDS)
      .populate("community", COMMUNITY_FIELDS)
      .lean();

    const hasMore = docs.length > limit;
    const posts = docs.slice(0, limit);

    res.json({
      posts: await withReaderInfo(posts, req.user?._id),
      page,
      hasMore,
      sort,
    });
  } catch (err) {
    handleDbError(err, res);
  }
};

// GET /api/posts/:id
const getPost = async (req, res) => {
  if (!isValidId(req.params.id))
    return res.status(404).json({ message: "Post not found" });

  try {
    const post = await Post.findById(req.params.id)
      .select("-summaryHash -__v")
      .populate("author", AUTHOR_FIELDS)
      .populate("community", COMMUNITY_FIELDS)
      .lean();
    if (!post) return res.status(404).json({ message: "Post not found" });

    const [withInfo] = await withReaderInfo([post], req.user?._id);
    res.json({ post: withInfo });
  } catch (err) {
    handleDbError(err, res);
  }
};

// GET /api/posts/community-search?q=<text>
const searchCommunities = async (req, res) => {
  const query = normalize(String(req.query.q || "").slice(0, 50));
  if (!query) return res.json({ communities: [] });

  const pattern = [...query].map(escapeRegex).join("[\\s_-]*");
  try {
    const found = await Community.find({
      name: { $regex: pattern, $options: "i" },
    })
      .select("name memberCount")
      .limit(50)
      .lean();

    // Best matches first: exact name, then names starting with the text, then bigger communities
    const rank = (c) => {
      const name = normalize(c.name);
      if (name === query) return 0;
      return name.startsWith(query) ? 1 : 2;
    };
    found.sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (b.memberCount || 0) - (a.memberCount || 0) ||
        a.name.localeCompare(b.name),
    );
    res.json({ communities: found.slice(0, SEARCH_LIMIT) });
  } catch (err) {
    handleDbError(err, res);
  }
};

// POST /api/posts   body: { title, body?, community: <name> }
const createPost = async (req, res) => {
  const { title, body, communityId, community: communityName } = req.body || {};
  if (!communityId && !communityName)
    return res.status(400).json({ message: "Choose a community" });

  try {
    const community = await findCommunityForPost({
      communityId,
      community: communityName,
    });
    if (!community)
      return res.status(404).json({ message: "Community not found" });

    const post = await Post.create({
      title,
      body,
      author: req.user._id,
      community: community._id,
    });
    res.status(201).json({ post });
  } catch (err) {
    handleDbError(err, res);
  }
};

// PATCH /api/posts/:id   body: { body }
const updatePost = async (req, res) => {
  if (!isValidId(req.params.id))
    return res.status(404).json({ message: "Post not found" });

  const newBody = req.body?.body;
  if (typeof newBody !== "string") {
    return res.status(400).json({ message: "Body is required" });
  }

  try {
    // author in the filter: the ownership check and the update are one atomic step
    const post = await Post.findOneAndUpdate(
      { _id: req.params.id, author: req.user._id },
      { body: newBody, edited: true },
      { returnDocument: "after", runValidators: true },
    ).select("body edited updatedAt");

    if (!post) {
      const exists = await Post.exists({ _id: req.params.id });
      return exists
        ? res.status(403).json({ message: "You can only edit your own posts" })
        : res.status(404).json({ message: "Post not found" });
    }
    res.json({ post });
  } catch (err) {
    handleDbError(err, res);
  }
};

// POST /api/posts/:id/join   Join the community of this post (found by its id)
const joinPostCommunity = async (req, res) => {
  if (!isValidId(req.params.id))
    return res.status(404).json({ message: "Post not found" });

  try {
    const post = await Post.findById(req.params.id).select("community");
    if (!post) return res.status(404).json({ message: "Post not found" });

    const community = await Community.findById(post.community).select("_id");
    if (!community)
      return res.status(404).json({ message: "Community not found" });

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
      throw err;
    }

    // $inc keeps the count right when several people join at once
    const updated = await Community.findByIdAndUpdate(
      community._id,
      { $inc: { memberCount: 1 } },
      { returnDocument: "after" },
    ).select("name memberCount");

    res.json({ community: updated, isMember: true });
  } catch (err) {
    handleDbError(err, res);
  }
};

const removePostAndChildren = async (postId) => {
  await Promise.all([
    Post.deleteOne({ _id: postId }),
    Vote.deleteMany({ post: postId }),
    Comment.deleteMany({ postId }),
    PostAction.deleteMany({ post: postId }),
  ]);
};

// DELETE /api/posts/:id   author or the community's moderator
const deletePost = async (req, res) => {
  if (!isValidId(req.params.id))
    return res.status(404).json({ message: "Post not found" });

  try {
    const post = await Post.findById(req.params.id).select("author community");
    if (!post) return res.status(404).json({ message: "Post not found" });

    let allowed = post.author.equals(req.user._id);
    if (!allowed) {
      const community = await Community.findById(post.community).select(
        MODERATOR_FIELD,
      );
      allowed = Boolean(community?.[MODERATOR_FIELD]?.equals?.(req.user._id));
    }
    if (!allowed)
      return res.status(403).json({ message: "You cannot delete this post" });

    await removePostAndChildren(post._id);
    res.json({ message: "Post deleted" });
  } catch (err) {
    handleDbError(err, res);
  }
};

module.exports = {
  listPosts,
  getPost,
  searchCommunities,
  createPost,
  updatePost,
  deletePost,
  removePostAndChildren,
  joinPostCommunity,
};
