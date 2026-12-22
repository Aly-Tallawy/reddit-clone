const Comment = require("../models/Comment");

// Counts each post's active comments and hides internal fields
const commentCountAndCleanup = () => [
  {
    $lookup: {
      from: Comment.collection.name,
      localField: "_id",
      foreignField: "postId",
      pipeline: [{ $match: Comment.activeStatusFilter() }, { $count: "n" }],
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

module.exports = { commentCountAndCleanup };
