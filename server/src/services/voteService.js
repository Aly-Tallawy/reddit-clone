const mongoose = require('mongoose');
const Post = require('../models/Post');
const User = require('../models/User');
const Vote = require('../models/Vote');

class VoteError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// ups and downs for many posts in one query, keyed by post id
async function countVotes(postIds) {
  const rows = await Vote.aggregate([
    { $match: { post: { $in: postIds }, value: { $ne: 0 } } },
    {
      $group: {
        _id: '$post',
        ups: { $sum: { $cond: [{ $eq: ['$value', 1] }, 1, 0] } },
        downs: { $sum: { $cond: [{ $eq: ['$value', -1] }, 1, 0] } },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
}

// how many up and down votes, plus the percent that are up (null when nobody voted)
const tally = (counts) => {
  const upvotes = counts?.ups ?? 0;
  const downvotes = counts?.downs ?? 0;
  const total = upvotes + downvotes;
  return { upvotes, downvotes, upvoteRatio: total ? Math.round((upvotes / total) * 100) : null };
};

async function castVote(userId, postId, value) {
  if (!mongoose.isValidObjectId(postId)) throw new VoteError(400, 'Invalid post id');
  if (![-1, 0, 1].includes(value)) throw new VoteError(400, 'value must be -1, 0 or 1');
  const activePost = { _id: postId, status: { $in: ['active', null] } };
  if (!(await Post.exists(activePost))) throw new VoteError(404, 'Post not found');

  const filter = { user: userId, post: postId };
  const update = { $set: { value } };

  let before;
  try {
    before = await Vote.findOneAndUpdate(filter, update, { upsert: true, returnDocument: 'before' });
  } catch (err) {
    if (err.code !== 11000) throw err;
    // someone else inserted it first, so just update it
    before = await Vote.findOneAndUpdate(filter, update, { returnDocument: 'before' });
  }

  const delta = value - (before ? before.value : 0);

  const post = await Post.findOneAndUpdate(
    activePost,
    { $inc: { score: delta } },
    { returnDocument: 'after', timestamps: false }
  ).select('score author');

  if (!post) {
    const pending = { ...filter, value };
    if (before) await Vote.updateOne(pending, { $set: { value: before.value } });
    else await Vote.deleteOne(pending);
    throw new VoteError(404, 'Post not found');
  }

  // voting on your own post doesn't earn karma
  if (delta !== 0 && post.author && !post.author.equals(userId)) {
    await User.updateOne({ _id: post.author }, { $inc: { karma: delta } }, { timestamps: false });
  }

  const counts = (await countVotes([post._id])).get(String(post._id));
  return { score: post.score, myVote: value, ...tally(counts) };
}

async function attachMyVotes(posts, userId) {
  if (posts.length === 0) return [];
  const ids = posts.map((p) => p._id);

  const [counts, votes] = await Promise.all([
    countVotes(ids),
    userId ? Vote.find({ user: userId, post: { $in: ids } }).lean() : [],
  ]);
  const byPost = new Map(votes.map((v) => [String(v.post), v.value]));

  return posts.map((p) => ({
    ...p,
    myVote: byPost.get(String(p._id)) ?? 0,
    ...tally(counts.get(String(p._id))),
  }));
}

module.exports = { castVote, attachMyVotes, VoteError };
