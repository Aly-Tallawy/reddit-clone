const express = require("express");
const {
  listPosts,
  getPost,
  searchCommunities,
  createPost,
  updatePost,
  deletePost,
  joinPostCommunity,
} = require("../controllers/postController");
const { protect, optionalAuth } = require("../middleware/auth");

const router = express.Router();

// Declared before "/:id" so "community-search" is never read as a post id
router.get("/community-search", searchCommunities);
router.get("/", optionalAuth, listPosts);
router.get("/:id", optionalAuth, getPost);

router.post("/", protect, createPost);
router.post("/:id/join", protect, joinPostCommunity);
router.patch("/:id", protect, updatePost);
router.delete("/:id", protect, deletePost);

module.exports = router;
