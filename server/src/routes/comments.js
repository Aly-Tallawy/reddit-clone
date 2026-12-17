const express = require("express");
const router = express.Router();    
const {getComments,createComment,editComment,deleteComment,voteOnComment}
    = require("../controllers/commentController");
const { protect, optionalAuth } = require("../middleware/auth");

router.get("/post/:postId",optionalAuth,getComments);
router.post("/post/:postId",protect,createComment);
router.post("/:commentId/vote",protect,voteOnComment);
router.patch("/:commentId",protect,editComment);
router.delete("/:commentId",protect,deleteComment);
module.exports = router;
