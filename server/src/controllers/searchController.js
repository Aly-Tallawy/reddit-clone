const User = require('../models/User');
const Community = require('../models/Community');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Membership = require('../models/Membership');
const PostAction = require('../models/PostAction');
const { attachMyVotes } = require('../services/voteService');

// Makes typed text safe: a "." is searched as a dot, not as "any character".
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const LIMIT = 10;
const SUGGEST_LIMIT = 5;

const VISIBLE = { $nin: ['removed', 'deleted'] };
const ACTIVE_COMMENT = {
  $or: [{ status: 'active' }, { status: null, isDeleted: { $ne: true } }],
};
const AUTHOR_FIELDS = 'username avatarUrl';
const COMMUNITY_FIELDS = 'name themeColor';

const findUsers = async (regex, limit) => {
  const matches = await User.find({
    $or: [{ username: regex }, { displayName: regex }],
  })
    .select('username displayName avatarUrl bio') // public fields only, never email or password
    .limit(limit * 2)
    .lean();

  // A username match ranks ahead of a displayName-only match.
  return matches
    .sort((a, b) => regex.test(b.username || '') - regex.test(a.username || ''))
    .slice(0, limit);
};

const findCommunities = async (regex, limit) => {
  if (typeof Community?.find !== 'function') return [];

  // A community matches when the typed text is in its name OR its description.
  // Biggest communities first; fetch extra so name-match ranking has room to pick.
  const matches = await Community.find({
    $or: [{ name: regex }, { description: regex }],
  })
    .select('name description memberCount themeColor createdAt') // never creator or nameLower
    .sort({ memberCount: -1, createdAt: -1 })
    .limit(limit * 2)
    .lean();

  // A match in the NAME is a better answer than a match in the description,
  // so those go first. Array.sort is stable: size order is kept inside each group.
  return matches
    .sort((a, b) => regex.test(b.name || '') - regex.test(a.name || ''))
    .slice(0, limit);
};

const attachReaderFlags = async (posts, userId) => {
  if (!userId) {
    return posts.map((p) => ({ ...p, joined: false, saved: false, hidden: false }));
  }

  const communityId = (p) => {
    const raw = p.community?._id ?? p.community;
    return raw ? String(raw) : null;
  };
  const communityIds = [...new Set(posts.map(communityId).filter(Boolean))];

  const [memberships, actions] = await Promise.all([
    communityIds.length > 0
      ? Membership.find({
          user: userId,
          community: { $in: communityIds },
        })
          .select('community')
          .lean()
      : [],
    PostAction.find({
      user: userId,
      post: { $in: posts.map((p) => p._id) },
      type: { $in: ['saved', 'hidden'] },
    })
      .select('post type')
      .lean(),
  ]);

  const joinedIds = new Set(memberships.map((m) => String(m.community)));
  const has = (type, post) =>
    actions.some((a) => a.type === type && String(a.post) === String(post._id));

  return posts.map((p) => {
    const cid = communityId(p);
    return {
      ...p,
      joined: cid ? joinedIds.has(cid) : false,
      saved: has('saved', p),
      hidden: has('hidden', p),
    };
  });
};

const findPosts = async (regex, sort, userId, limit) => {
  if (typeof Post?.aggregate !== 'function') return [];

  const postSort = sort === 'new' ? 'new' : sort === 'top' ? 'top' : 'relevance';
  const match = {
    status: VISIBLE,
    $or: [{ title: regex }, { body: regex }],
  };

  if (userId) {
    const hiddenIds = await PostAction.distinct('post', {
      user: userId,
      type: 'hidden',
    });
    if (hiddenIds.length) match._id = { $nin: hiddenIds };
  }

  const mongoSort =
    postSort === 'new'
      ? { createdAt: -1, _id: -1 }
      : { score: -1, createdAt: -1, _id: -1 };

  const docs = await Post.aggregate([
    { $match: match },
    { $sort: mongoSort },
    { $limit: postSort === 'relevance' ? limit * 2 : limit },
    {
      $lookup: {
        from: Comment.collection.name,
        localField: '_id',
        foreignField: 'postId',
        pipeline: [{ $match: ACTIVE_COMMENT }, { $count: 'n' }],
        as: 'commentStats',
      },
    },
    {
      $addFields: {
        commentCount: { $ifNull: [{ $arrayElemAt: ['$commentStats.n', 0] }, 0] },
      },
    },
    { $project: { commentStats: 0, summaryHash: 0, __v: 0 } },
  ]);

  if (docs.length === 0) return [];

  // Under relevance, matches in the title rank ahead of body-only matches.
  const ranked =
    postSort === 'relevance'
      ? docs.sort((a, b) => regex.test(b.title || '') - regex.test(a.title || '')).slice(0, limit)
      : docs;

  await Post.populate(ranked, [
    { path: 'author', select: AUTHOR_FIELDS },
    { path: 'community', select: COMMUNITY_FIELDS },
  ]);

  const withVotes = await attachMyVotes(ranked, userId);
  return attachReaderFlags(withVotes, userId);
};

// GET /api/search?q=text&sort=relevance|new|top   (public: guests can search too)
// Returns { users: [...], communities: [...], posts: [...] }
const search = async (req, res) => {
  const regex = new RegExp(escapeRegex(req.searchTerm), 'i'); // 'i' = ignore capitals
  const sort = req.query.sort;

  // All three lookups are independent, so run them in parallel.
  const [users, communities, posts] = await Promise.all([
    findUsers(regex, LIMIT),
    findCommunities(regex, LIMIT),
    findPosts(regex, sort, req.user?._id, LIMIT),
  ]);

  res.json({ users, communities, posts });
};

// GET /api/search/suggest?q=text   (public: fast autocomplete for the header search bar)
// Returns { communities: [...], users: [...] } (up to 5 each)
const suggest = async (req, res) => {
  const regex = new RegExp(escapeRegex(req.searchTerm), 'i');

  const [communities, users] = await Promise.all([
    findCommunities(regex, SUGGEST_LIMIT),
    findUsers(regex, SUGGEST_LIMIT),
  ]);

  res.json({
    communities: communities.map(({ _id, name, memberCount, themeColor }) => ({
      _id,
      name,
      memberCount,
      themeColor,
    })),
    users: users.map(({ _id, username, displayName, avatarUrl }) => ({
      _id,
      username,
      displayName,
      avatarUrl,
    })),
  });
};

module.exports = { search, suggest };
