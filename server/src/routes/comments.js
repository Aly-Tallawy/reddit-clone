const express = require("express");
const router = express.Router();    
const {getComments,createComment,editComment,deleteComment,} 
    = require("../controllers/commentController");
const { protect } = require("../middleware/auth");

router.get("/post/:postId",getComments);
router.post("/post/:postId",protect,createComment);
router.patch("/:commentId",protect,editComment);
router.delete("/:commentId",protect,deleteComment);
module.exports = router;