const { castVote } = require('../services/voteService');

const vote = async (req, res) => {
  const result = await castVote(req.user._id, req.params.postId, req.body?.value);
  res.json(result);
};

const removeVote = async (req, res) => {
  const result = await castVote(req.user._id, req.params.postId, 0);
  res.json(result);
};

module.exports = { vote, removeVote };