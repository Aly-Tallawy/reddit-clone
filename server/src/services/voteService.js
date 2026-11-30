const mongoose = require('mongoose');
const Post = require('../models/Post');
const Vote = require('../models/Vote');

class VoteError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function castVote(userId, postId, value) {
  if (!mongoose.isValidObjectId(postId)) throw new VoteError(400, 'Invalid post id');
  if (![-1, 0, 1].includes(value)) throw new VoteError(400, 'value must be -1, 0 or 1');
  if (!(await Post.exists({ _id: postId }))) throw new VoteError(404, 'Post not found');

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

  const post = await Post.findByIdAndUpdate(
    postId,
    { $inc: { score: delta } },
    { returnDocument: 'after', timestamps: false }
  ).select('score');

  if (!post) {
    await Vote.deleteOne(filter);
    throw new VoteError(404, 'Post not found');
  }

  return { score: post.score, myVote: value };
}

async function attachMyVotes(posts, userId) {
  if (!userId || posts.length === 0) return posts.map((p) => ({ ...p, myVote: 0 }));

  const votes = await Vote.find({ user: userId, post: { $in: posts.map((p) => p._id) } }).lean();
  const byPost = new Map(votes.map((v) => [String(v.post), v.value]));
  return posts.map((p) => ({ ...p, myVote: byPost.get(String(p._id)) ?? 0 }));
}

module.exports = { castVote, attachMyVotes, VoteError };