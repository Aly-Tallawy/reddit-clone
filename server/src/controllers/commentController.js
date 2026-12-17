const Comment = require("../models/Comment");
const Post = require("../models/Post");
const mongoose = require("mongoose");
const { attachCommentVotes, castCommentVote } = require("../services/commentVoteService");

const getComments = async (req,res,next) => {
    try {
      const postId= req.params.postId;
      if (!mongoose.isObjectIdOrHexString(postId)) {
        return res.status(400).json({ message: "Invalid post ID" });
      }
      const comments = await Comment.find({postId:postId})
     .populate("authorId", "username avatarUrl")
     .lean();

      const visibleComments = comments.map(Comment.publicComment);

      res.status(200).json(await attachCommentVotes(visibleComments, req.user?._id));
    } catch (error) {
            next(error);
        }
}

const createComment = async (req,res,next) => {
    try 
    {
        const postId= req.params.postId;
        const authorId= req.user._id;
        const content = req.body.content;
        const parentCommentId = req.body.parentCommentId;

        if (!mongoose.isObjectIdOrHexString(postId)) {
          return res.status(400).json({ message: "Invalid post ID" });
        }
        if (parentCommentId != null && !mongoose.isObjectIdOrHexString(parentCommentId)) {
          return res.status(400).json({ message: "Invalid parent comment ID" });
        }

        if (typeof content !== "string" || !content.trim()){
        return res.status(400).json({ message: "Invalid comment content" });
        }
        const post = await Post.findById(postId);
        if (!post){
            return res.status(404).json({ message: "Post not found" });
        }
    
        if (parentCommentId) {
            const parentComment = await Comment.findById(parentCommentId);

            if (!parentComment) {
                return res.status(404).json({ message: "Parent comment not found" });
            }
        
            if (!parentComment.postId.equals(postId)) {
                return res.status(400).json({
                    message: "Parent comment belongs to a different post"
                });
            }
            if (parentComment.status !== "active") {
                return res.status(400).json({
                    message: `Cannot reply to a ${parentComment.status} comment`
                });
            }
        }  

        const comment = await Comment.create({
            postId: postId,
            authorId: authorId,
            content: content,
            parentCommentId: parentCommentId
        });

        await comment.populate("authorId", "username avatarUrl");
        return res.status(201).json(comment);
    } 
    catch (error) {
        next(error);
    }

}

const editComment= async (req,res,next) => {
    try 
    {
        const commentId= req.params.commentId;
        const authorId= req.user._id;
        const content= req.body.content;
            
        if (typeof content !== "string" || !content.trim()){
            return res.status(400).json({ message: "Invalid comment content" });
        }
        if (!mongoose.isObjectIdOrHexString(commentId)) {
          return res.status(400).json({ message: "Invalid comment ID" });
        }
        const comment= await Comment.findById(commentId);

        if (!comment){
            return res.status(404).json({message:"Comment not found"});
        }
        if(!comment.authorId.equals(authorId)){
            return res.status(403).json({message:"You can only edit your own comments"})
        }
        if (comment.status !== "active") {
            return res.status(400).json({
                message: `Cannot edit a ${comment.status} comment`
            });
        }

        const changes = { content: content.trim() };
        if (changes.content !== comment.content) {
            changes.editedAt = new Date();
        }
        const updated = await Comment.findOneAndUpdate(
            Comment.activeFilter(commentId),
            { $set: changes },
            { returnDocument: "after", runValidators: true }
        ).populate("authorId", "username avatarUrl");
        if (!updated) {
            return res.status(409).json({ message: "Comment is no longer active" });
        }
        return res.status(200).json(updated);
    } catch (error) {
        next(error);
    }
}

const deleteComment= async (req,res,next) => {
    try {
        const commentId= req.params.commentId;
        const authorId= req.user._id;
        if (!mongoose.isObjectIdOrHexString(commentId)) {
          return res.status(400).json({ message: "Invalid comment ID" });
        }
        const comment=await Comment.findById(commentId);
        if(!comment){
            return res.status(404).json({message:"comment not found"});
        }
        if(!comment.authorId.equals(authorId)){
            return res.status(403).json({message:"you can only delete your own comments"});
        }
        if (comment.status === "removed") {
            return res.status(400).json({ message: "Cannot delete a removed comment" });
        }
        if (comment.status === "active") {
            const result = await Comment.updateOne(
                Comment.activeFilter(commentId),
                { $set: { status: "deleted", content: "[deleted]" } }
            );
            if (!result.matchedCount) {
                return res.status(409).json({ message: "Comment is no longer active" });
            }
        }
        return res.status(200).json({message:"Comment deleted successfully"});
    } catch (error) {
        next(error);
    }
}

const voteOnComment = async (req, res) => {
    const result = await castCommentVote(req.user._id, req.params.commentId, req.body?.value);
    res.json(result);
};

module.exports = {
    getComments,
    createComment,
    editComment,
    deleteComment,
    voteOnComment
};
