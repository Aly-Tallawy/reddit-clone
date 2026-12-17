const express = require("express");
const {
  createCommunity,
  getCommunity,
  getMyCommunities,
  joinCommunity,
  leaveCommunity,
  updateCommunity,
  removePost,
  removeComment,
  getMembers,
  setMemberRole,
} = require("../controllers/communityController");
const { protect, optionalAuth } = require("../middleware/auth");

const router = express.Router();

// "/mine" is declared BEFORE "/:name", so "mine" is never read as a name.
router.get("/mine", protect, getMyCommunities);

router.post("/", protect, createCommunity);
router.get("/:name", optionalAuth, getCommunity);
router.post("/:name/join", protect, joinCommunity);
router.post("/:name/leave", protect, leaveCommunity);
router.patch("/:name", protect, updateCommunity);

// Who is inside, and who is allowed to moderate.
router.get("/:name/members", protect, getMembers);
router.patch("/:name/members/:username", protect, setMemberRole);

router.delete("/:name/posts/:postId", protect, removePost);
router.delete("/:name/comments/:commentId", protect, removeComment);

module.exports = router;
