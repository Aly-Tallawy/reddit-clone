const mongoose = require("mongoose");
const Post = require("../models/Post");
const Vote = require("../models/Vote");
const Comment = require("../models/Comment");
const Community = require("../models/Community");
const Membership = require("../models/Membership");
const Follow = require("../models/Follow");
const PostAction = require("../models/PostAction");
const { attachMyVotes } = require("../services/voteService");
const { handleDbError } = require("./authController");
const { cleanPostMedia, destroyMedia } = require("../services/mediaService");
const { isModerator } = require("./communityController");

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 25;
const SEARCH_LIMIT = 8;

const AUTHOR_FIELDS = "username avatarUrl defaultAvatar";
const COMMUNITY_FIELDS = "name themeColor iconUrl"; // iconUrl = the community logo

// Removed (by a moderator) and deleted posts never appear in lists.
// $nin also keeps older posts that were saved before "status" existed.
const VISIBLE = { $nin: ["removed", "deleted"] };

// _id is the last tie-breaker so pages never overlap or skip posts
const SORTS = {
  hot: { hot: -1, _id: -1 },
  new: { createdAt: -1, _id: -1 },
  top: { score: -1, createdAt: -1, _id: -1 },
};

const DAY = 24 * 60 * 60 * 1000;
const TIME_WINDOWS = {
  hour: DAY / 24,
  day: DAY,
  week: 7 * DAY,
  month: 30 * DAY,
  year: 365 * DAY,
  all: null,
};

// Reddit's hot formula: sign(score) * log10(max(|score|, 1)) + (createdAtSeconds - epoch) / 45000
const REDDIT_EPOCH_SECONDS = 1134028003;
const HOT_DECAY_SECONDS = 45000;

const hotExpression = {
  $add: [
    {
      $multiply: [
        { $cmp: ["$score", 0] },
        { $log10: { $max: [{ $abs: "$score" }, 1] } },
      ],
    },
    {
      $divide: [
        {
          $subtract: [
            { $divide: [{ $toLong: "$createdAt" }, 1000] },
            REDDIT_EPOCH_SECONDS,
          ],
        },
        HOT_DECAY_SECONDS,
      ],
    },
  ],
};

// Same rule as the comments API: only active comments count (old ones may have no status)
const ACTIVE_COMMENT = {
  $or: [{ status: "active" }, { status: null, isDeleted: { $ne: true } }],
};

// Counts each post's active comments and hides internal fields
const commentCountAndCleanup = () => [
  {
    $lookup: {
      from: Comment.collection.name,
      localField: "_id",
      foreignField: "postId",
      pipeline: [{ $match: ACTIVE_COMMENT }, { $count: "n" }],
      as: "commentStats",
    },
  },
  {
    $addFields: {
      commentCount: { $ifNull: [{ $arrayElemAt: ["$commentStats.n", 0] }, 0] },
    },
  },
  { $project: { commentStats: 0, summaryHash: 0, hot: 0, __v: 0 } },
];

const populateRefs = (posts) =>
  Post.populate(posts, [
    { path: "author", select: AUTHOR_FIELDS },
    { path: "community", select: COMMUNITY_FIELDS },
  ]);

const isValidId = (id) => mongoose.isObjectIdOrHexString(id);

// Community search: case-insensitive, ignores spaces, "_" and "-" (so "web dev" finds r/web_dev)
const SEPARATORS = /[\s_-]+/g;
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalize = (text) => text.toLowerCase().replace(SEPARATORS, "");

const findCommunityByName = (name) =>
  Community.findOne({ nameLower: String(name).trim().toLowerCase() }).select(
    "_id name",
  );

// The picked community's id when there is one, otherwise its typed name
const findCommunityForPost = ({ communityId, community }) =>
  isValidId(communityId)
    ? Community.findById(communityId).select("_id name")
    : findCommunityByName(community);

// Adds what depends on the reader to each post:
// joined (member of its community?), saved and hidden (from Save / Hide)
const attachReaderFlags = async (posts, userId) => {
  const communityId = (p) => String(p.community?._id ?? p.community);
  if (!userId) {
    return posts.map((p) => ({
      ...p,
      joined: false,
      saved: false,
      hidden: false,
    }));
  }

  const [memberships, actions] = await Promise.all([
    Membership.find({
      user: userId,
      community: { $in: [...new Set(posts.map(communityId))] },
    })
      .select("community")
      .lean(),
    PostAction.find({
      user: userId,
      post: { $in: posts.map((p) => p._id) },
      type: { $in: ["saved", "hidden"] },
    })
      .select("post type")
      .lean(),
  ]);
  const joinedIds = new Set(memberships.map((m) => String(m.community)));
  const has = (type, post) =>
    actions.some((a) => a.type === type && String(a.post) === String(post._id));

  return posts.map((p) => ({
    ...p,
    joined: joinedIds.has(communityId(p)),
    saved: has("saved", p),
    hidden: has("hidden", p),
  }));
};

const withReaderInfo = async (posts, userId) =>
  attachReaderFlags(await attachMyVotes(posts, userId), userId);

// GET /api/posts?sort=hot|new|top&t=hour|day|week|month|year|all&page=1&limit=10&community=<name>
const listPosts = async (req, res) => {
  const sort = SORTS[req.query.sort] ? req.query.sort : "hot";
  const t = req.query.t in TIME_WINDOWS ? req.query.t : "all";
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(
    Math.max(parseInt(req.query.limit, 10) || DEFAULT_LIMIT, 1),
    MAX_LIMIT,
  );

  try {
    const match = { status: VISIBLE };
    if (req.query.feed === "following") {
      if (!req.user) {
        return res.status(401).json({ message: "Not logged in" });
      }
      const followingIds = await Follow.distinct("following", {
        follower: req.user._id,
      });
      if (followingIds.length === 0) {
        return res.json({ posts: [], page, hasMore: false, sort, t });
      }
      match.author = { $in: followingIds };
    }
    if (req.query.community) {
      const community = await findCommunityByName(req.query.community);
      if (!community)
        return res.status(404).json({ message: "Community not found" });
      match.community = community._id;
      // Like Reddit, the moderator still sees removed posts (greyed out)
      if (req.user && (await isModerator(req.user._id, community._id))) {
        match.status = { $ne: "deleted" };
      }
    }
    if (sort === "top" && TIME_WINDOWS[t]) {
      match.createdAt = { $gte: new Date(Date.now() - TIME_WINDOWS[t]) };
    }
    // Like Reddit, posts the reader hid don't come back in the feed
    if (req.user) {
      const hiddenIds = await PostAction.distinct("post", {
        user: req.user._id,
        type: "hidden",
      });
      if (hiddenIds.length) match._id = { $nin: hiddenIds };
    }

    const pipeline = [{ $match: match }];
    if (sort === "hot") pipeline.push({ $addFields: { hot: hotExpression } });
    pipeline.push(
      { $sort: SORTS[sort] },
      { $skip: (page - 1) * limit },
      { $limit: limit + 1 }, // one extra post tells us whether another page exists
      ...commentCountAndCleanup(),
    );

    const docs = await Post.aggregate(pipeline);
    const hasMore = docs.length > limit;
    const posts = docs.slice(0, limit);
    await populateRefs(posts);

    res.json({
      posts: await withReaderInfo(posts, req.user?._id),
      page,
      hasMore,
      sort,
      t,
    });
  } catch (err) {
    handleDbError(err, res);
  }
};

// GET /api/posts/:id   (also returns removed posts, with their status, for the post page)
const getPost = async (req, res) => {
  if (!isValidId(req.params.id))
    return res.status(404).json({ message: "Post not found" });

  try {
    const [post] = await Post.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(req.params.id) } },
      ...commentCountAndCleanup(),
    ]);
    if (!post) return res.status(404).json({ message: "Post not found" });

    await populateRefs([post]);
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

// POST /api/posts   body: { type: "text"|"link"|"media", title, body?, url?, media?, communityId?, community?: <name> }
const createPost = async (req, res) => {
  const {
    type = "text",
    title,
    body,
    url,
    media,
    communityId,
    community: communityName,
  } = req.body || {};
  if (!communityId && !communityName) {
    return res.status(400).json({ message: "Choose a community" });
  }

  // Images & Video: only files uploaded to our Cloudinary account are accepted
  let cleanMedia = [];
  if (type === "media") {
    const checked = cleanPostMedia(media);
    if (checked.error) return res.status(400).json({ message: checked.error });
    cleanMedia = checked.media;
  }

  try {
    const community = await findCommunityForPost({
      communityId,
      community: communityName,
    });
    if (!community)
      return res.status(404).json({ message: "Community not found" });

    const post = await Post.create({
      type,
      title,
      body,
      url,
      media: cleanMedia,
      author: req.user._id,
      community: community._id,
    });
    res.status(201).json({ post });
  } catch (err) {
    handleDbError(err, res);
  }
};

// PATCH /api/posts/:id   body: { body, media? }
const updatePost = async (req, res) => {
  if (!isValidId(req.params.id))
    return res.status(404).json({ message: "Post not found" });

  const newBody = req.body?.body;
  if (typeof newBody !== "string") {
    return res.status(400).json({ message: "Body is required" });
  }

  const changes = { body: newBody, edited: true };
  const media = req.body.media;
  if (media !== undefined) {
    if (Array.isArray(media) && media.length === 0) {
      changes.type = "text";
      changes.media = [];
    } else {
      const checked = cleanPostMedia(media);
      if (checked.error) return res.status(400).json({ message: checked.error });
      changes.media = checked.media;
    }
  }

  try {
    // author in the filter: the ownership check and the update are one atomic step
    const post = await Post.findOneAndUpdate(
      {
        _id: req.params.id,
        author: req.user._id,
        type: media === undefined ? { $in: ["text", "media"] } : "media",
        status: VISIBLE,
      },
      { $set: changes },
      { returnDocument: "after", runValidators: true },
    ).select("body type media edited updatedAt");

    if (!post) {
      const existing = await Post.findById(req.params.id).select(
        "author status type",
      );
      if (!existing) return res.status(404).json({ message: "Post not found" });
      if (!existing.author.equals(req.user._id)) {
        return res
          .status(403)
          .json({ message: "You can only edit your own posts" });
      }
      if (existing.type === "link") {
        return res
          .status(400)
          .json({ message: "Link posts can't be edited" });
      }
      if (media !== undefined && existing.type !== "media") {
        return res.status(409).json({ message: "Only media posts can change attachments" });
      }
      return res
        .status(409)
        .json({ message: "This post was removed and can't be edited" });
    }
    res.json({ post });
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

// DELETE /api/posts/:id   only the author (moderators remove posts through the communities API)
const deletePost = async (req, res) => {
  if (!isValidId(req.params.id))
    return res.status(404).json({ message: "Post not found" });

  try {
    const post = await Post.findById(req.params.id).select("author media");
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (!post.author.equals(req.user._id)) {
      return res
        .status(403)
        .json({ message: "You can only delete your own posts" });
    }

    await removePostAndChildren(post._id);
    destroyMedia(post.media); // not awaited: the files are removed in the background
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
};
