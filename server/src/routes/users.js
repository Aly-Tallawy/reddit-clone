const express = require("express");
const c = require("../controllers/userController");
const { protect, optionalAuth } = require("../middleware/auth");

const router = express.Router();

// "/me/..." routes come first so "me" is never read as a username
// (usernames need 3+ characters anyway).
router.patch("/me", protect, c.updateProfile);
router.get("/me/post-flags", protect, c.getPostFlags);
router.get("/me/lists/:list", protect, c.getMyList);
router.put("/me/saved/:postId", protect, c.savePost);
router.delete("/me/saved/:postId", protect, c.unsavePost);
router.put("/me/hidden/:postId", protect, c.hidePost);
router.delete("/me/hidden/:postId", protect, c.unhidePost);
router.put("/me/history/:postId", protect, c.recordView);
router.delete("/me/history", protect, c.clearHistory);

router.get("/:username", optionalAuth, c.getProfile);
router.get("/:username/overview", optionalAuth, c.getOverview);
router.get("/:username/posts", optionalAuth, c.getUserPosts);
router.get("/:username/comments", optionalAuth, c.getUserComments);
router.get("/:username/followers", optionalAuth, c.getFollowers);
router.get("/:username/following", optionalAuth, c.getFollowing);
router.post("/:username/follow", protect, c.follow);
router.delete("/:username/follow", protect, c.unfollow);

module.exports = router;
