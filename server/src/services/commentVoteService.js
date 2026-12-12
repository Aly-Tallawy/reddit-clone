const mongoose = require('mongoose');
const Comment = require('../models/Comment');
const CommentVote = require('../models/CommentVote');
const { VoteError } = require('./voteService');

async function getVoteTotals(commentIds, userId) {
  const totals = await CommentVote.aggregate([
    { $match: { comment: { $in: commentIds }, value: { $ne: 0 } } },
    {
      $group: {
        _id: '$comment',
        score: { $sum: '$value' },
        myVote: { $sum: { $cond: [{ $eq: ['$user', userId ?? null] }, '$value', 0] } },
      },
    },
  ]);

  return new Map(totals.map(({ _id, score, myVote }) => [String(_id), { score, myVote }]));
}

async function attachCommentVotes(comments, userId) {
  const ids = comments.filter((comment) => !comment.isDeleted).map((comment) => comment._id);
  const totals = ids.length ? await getVoteTotals(ids, userId) : new Map();

  return comments.map((comment) => ({
    ...comment,
    ...(totals.get(String(comment._id)) ?? { score: 0, myVote: 0 }),
  }));
}

async function castCommentVote(userId, commentId, value) {
  if (!mongoose.isObjectIdOrHexString(commentId)) throw new VoteError(400, 'Invalid comment ID');
  if (![-1, 0, 1].includes(value)) throw new VoteError(400, 'value must be -1, 0 or 1');

  const comment = await Comment.findById(commentId).select('isDeleted').lean();
  if (!comment || comment.isDeleted) throw new VoteError(404, 'Comment not found');

  const filter = { comment: comment._id, user: userId };
  const update = { $set: { value } };
  try {
    await CommentVote.updateOne(filter, update, { upsert: value !== 0 });
  } catch (error) {
    if (error.code !== 11000) throw error;
    await CommentVote.updateOne(filter, update);
  }

  const totals = await getVoteTotals([comment._id], userId);
  return totals.get(String(comment._id)) ?? { score: 0, myVote: 0 };
}

module.exports = { attachCommentVotes, castCommentVote };
