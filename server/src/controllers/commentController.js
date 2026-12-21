const Comment = require("../models/Comment");
const { isOurMedia, UPLOAD_KINDS } = require("../services/mediaService");
const Post = require("../models/Post");
const mongoose = require("mongoose");
const { attachCommentVotes, castCommentVote } = require("../services/commentVoteService");

function validCommentImage(image) {
    if (image.kind !== "image" || !isOurMedia(image, "image", UPLOAD_KINDS["post-image"].folder)) {
        return false;
    }
    // Match the entire delivery path, including the optional Cloudinary version.
    const path = image.url.split("/upload/").slice(1).join("/upload/");
    const match = path.match(/^(?:v\d+\/)?([a-zA-Z0-9_/-]+)\.(?:jpg|jpeg|png|gif|webp)$/i);
    return match?.[1] === image.publicId && [image.width, image.height].every(
        n => n == null || (Number.isSafeInteger(n) && n > 0)
    );
}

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
        const { content = "", image } = req.body;
        if (image != null && !validCommentImage(image)) {
            return res.status(400).json({ message: "Invalid comment image" });
        }
        const parentCommentId = req.body.parentCommentId;

        if (!mongoose.isObjectIdOrHexString(postId)) {
          return res.status(400).json({ message: "Invalid post ID" });
        }
        if (parentCommentId != null && !mongoose.isObjectIdOrHexString(parentCommentId)) {
          return res.status(400).json({ message: "Invalid parent comment ID" });
        }

        if (typeof content !== "string" || (!content.trim() && !image)){
        return res.status(400).json({ message: "Invalid comment content" });
        }
        const post = await Post.findById(postId);
        if (!post){
            return res.status(404).json({ message: "Post not found" });
        }
        if (post.status === "removed") {
            return res.status(403).json({ message: "Comments are closed on removed posts" });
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
            image: image ?? undefined,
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
            
        const removeImage = req.body.removeImage === true;
        if (typeof content !== "string"){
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
        if (!changes.content && (removeImage || !comment.image)) {
            return res.status(400).json({ message: "A comment needs text or an image" });
        }
        if (removeImage && comment.image) changes.image = null;
        if (changes.content !== comment.content || changes.image === null) {
            changes.editedAt = new Date();
        }
        const updated = await Comment.findOneAndUpdate(
            // Guard against another edit removing the image after our read.
            { ...Comment.activeFilter(commentId), ...(!changes.content && { image: { $ne: null } }) },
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
