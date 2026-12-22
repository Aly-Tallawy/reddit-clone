const Post = require("../models/Post");
const Comment = require("../models/Comment");
const Community = require("../models/Community");
const Vote = require("../models/Vote");
const Follow = require("../models/Follow");
const PostAction = require("../models/PostAction");
const { commentCountAndCleanup } = require("./postAggregation");
// Member 4's voteService is not in this branch yet. Until it lands, posts are
// returned without the viewer's own vote attached. Drop the fallback and go back
// to a plain require once services/voteService.js exists again.
let attachMyVotes;
try {
  ({ attachMyVotes } = require("./voteService"));
} catch {
  attachMyVotes = async (posts) => posts;
}

// Posts, comments, communities and votes are not in this branch yet, so their
// empty placeholder files resolve to {}. isModel lets the profile endpoints
// answer with zeros and empty lists instead of throwing. Remove these guards
// once the real models land.
const isModel = (m) => typeof m?.aggregate === "function";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 25;
const POST_POPULATE = [
  { path: "author", select: "username avatarUrl" },
  { path: "community", select: "name" },
];

const parsePaging = (query) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(
    Math.max(parseInt(query.limit, 10) || DEFAULT_LIMIT, 1),
    MAX_LIMIT,
  );
  return { page, limit, skip: (page - 1) * limit };
};

const activeCommentsBy = (authorId) => ({ authorId, ...Comment.activeStatusFilter() });

const getProfileStats = async (userId) => {
  const [
    karmaAgg,
    commentCount,
    followers,
    following,
    postCommunities,
    commentedPostIds,
  ] = await Promise.all([
    isModel(Post)
      ? Post.aggregate([
          { $match: { author: userId } },
          {
            $group: {
              _id: null,
              karma: { $sum: "$score" },
              posts: { $sum: 1 },
            },
          },
        ])
      : [],
    isModel(Comment)
      ? Comment.countDocuments(activeCommentsBy(userId))
      : 0,
    Follow.countDocuments({ following: userId }),
    Follow.countDocuments({ follower: userId }),
    isModel(Post) ? Post.distinct("community", { author: userId }) : [],
    isModel(Comment)
      ? Comment.distinct("postId", activeCommentsBy(userId))
      : [],
  ]);

  const commentCommunities =
    commentedPostIds.length && isModel(Post)
      ? await Post.distinct("community", { _id: { $in: commentedPostIds } })
      : [];
  const communityIds = [
    ...new Set([...postCommunities, ...commentCommunities].map(String)),
  ];
  const communities =
    isModel(Community) && communityIds.length
      ? await Community.find({ _id: { $in: communityIds } })
          .select("name")
          .limit(10)
          .lean()
      : [];

  const karma = karmaAgg[0]?.karma ?? 0;
  const postCount = karmaAgg[0]?.posts ?? 0;

  return {
    karma,
    postCount,
    commentCount,
    contributions: postCount + commentCount,
    followers,
    following,
    activeIn: {
      count: communityIds.length,
      communities: communities.map((c) => c.name),
    },
  };
};

const toPostItems = async (posts, viewerId) =>
  (await attachMyVotes(posts, viewerId)).map((p) => ({ kind: "post", ...p }));

const toCommentItem = (c) => ({
  kind: "comment",
  _id: c._id,
  content: c.content,
  imageUrl: c.image?.url,
  createdAt: c.createdAt,
  edited: Boolean(c.editedAt),
  post: c.postId
    ? {
        _id: c.postId._id,
        title: c.postId.title,
        community: c.postId.community,
      }
    : null,
});

const findUserPosts = (userId, skip, limit) =>
  !isModel(Post)
    ? Promise.resolve([])
    : Post.find({ author: userId })
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit)
    .select("-summaryHash -__v")
    .populate(POST_POPULATE)
    .lean();

const findUserComments = (userId, skip, limit) =>
  !isModel(Comment)
    ? Promise.resolve([])
    : Comment.find(activeCommentsBy(userId))
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit)
    .populate({
      path: "postId",
      select: "title community",
      populate: { path: "community", select: "name" },
    })
    .lean();

const listUserPosts = async (userId, paging, viewerId) => {
  const docs = await findUserPosts(userId, paging.skip, paging.limit + 1);
  return {
    items: await toPostItems(docs.slice(0, paging.limit), viewerId),
    hasMore: docs.length > paging.limit,
  };
};

const listUserComments = async (userId, paging) => {
  const docs = await findUserComments(userId, paging.skip, paging.limit + 1);
  return {
    items: docs.slice(0, paging.limit).map(toCommentItem),
    hasMore: docs.length > paging.limit,
  };
};

// Merges both lists by date. Fetching page*limit+1 from each is enough to fill any page.
const listOverview = async (userId, paging, viewerId) => {
  const need = paging.page * paging.limit + 1;
  const [posts, comments] = await Promise.all([
    findUserPosts(userId, 0, need),
    findUserComments(userId, 0, need),
  ]);

  const merged = [
    ...posts.map((p) => ({ kind: "post", doc: p, at: p.createdAt })),
    ...comments.map((c) => ({ kind: "comment", doc: c, at: c.createdAt })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));

  const window = merged.slice(paging.skip, paging.skip + paging.limit);
  const postItems = await toPostItems(
    window.filter((w) => w.kind === "post").map((w) => w.doc),
    viewerId,
  );
  const postById = new Map(postItems.map((p) => [String(p._id), p]));

  return {
    items: window.map((w) =>
      w.kind === "post"
        ? postById.get(String(w.doc._id))
        : toCommentItem(w.doc),
    ),
    hasMore: merged.length > paging.skip + paging.limit,
  };
};

// Loads posts by id and keeps the given order; deleted posts just drop out.
const postsInOrder = async (ids, viewerId, list) => {
  if (!isModel(Post)) return [];
  const match = { _id: { $in: ids } };
  let docs;
  if (list === "history") {
    docs = await Post.aggregate([{ $match: match }, ...commentCountAndCleanup()]);
    await Post.populate(docs, POST_POPULATE.map(ref => ({ ...ref, options: { lean: true } })));
  } else {
    docs = await Post.find(match).select("-summaryHash -__v").populate(POST_POPULATE).lean();
  }
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  const ordered = ids.map((id) => byId.get(String(id))).filter(Boolean);
  return toPostItems(ordered, viewerId);
};

const LISTS = {
  saved: { model: PostAction, filter: { type: "saved" } },
  hidden: { model: PostAction, filter: { type: "hidden" } },
  history: { model: PostAction, filter: { type: "viewed" } },
  upvoted: { model: Vote, filter: { value: 1 } },
  downvoted: { model: Vote, filter: { value: -1 } },
};

const listMine = async (list, userId, paging) => {
  const { model, filter } = LISTS[list];
  if (!isModel(model)) return { items: [], hasMore: false };
  const rows = await model
    .find({ user: userId, ...filter })
    .sort({ updatedAt: -1, _id: -1 })
    .skip(paging.skip)
    .limit(paging.limit + 1)
    .select("post")
    .lean();

  return {
    items: await postsInOrder(
      rows.slice(0, paging.limit).map((r) => r.post),
      userId,
      list,
    ),
    hasMore: rows.length > paging.limit,
  };
};

module.exports = {
  LISTS,
  parsePaging,
  getProfileStats,
  listUserPosts,
  listUserComments,
  listOverview,
  listMine,
};
