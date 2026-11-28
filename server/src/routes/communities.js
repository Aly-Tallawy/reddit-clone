const express = require("express");
const {
  createCommunity,
  getCommunity,
  getMyCommunities,
  joinCommunity,
  leaveCommunity,
} = require("../controllers/communityController");
const { protect, optionalAuth } = require("../middleware/auth");

const router = express.Router();

// "/mine" is declared BEFORE "/:name", so "mine" is never read as a name.
router.get("/mine", protect, getMyCommunities);

router.post("/", protect, createCommunity);
router.get("/:name", optionalAuth, getCommunity);
router.post("/:name/join", protect, joinCommunity);
router.post("/:name/leave", protect, leaveCommunity);

module.exports = router;
