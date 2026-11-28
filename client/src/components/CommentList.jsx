import { useState } from "react";
import CommentForm from "./CommentForm";

function CommentList({ comments, onReply, onDelete, onEdit,currentUserId }) {

    const [replyingTo, setReplyingTo] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const rootComments = comments.filter(
        (comment) => comment.parentCommentId === null
    );
    const getReplies = (commentId) => {
      return comments.filter((comment) => comment.parentCommentId === commentId);
    };
    const renderComment = (comment) => 
    { const replies = getReplies(comment._id);
      const isOwner = !!currentUserId && comment.authorId === currentUserId;
        return (
            <div key={comment._id}>
                <p>{comment.content}</p>
                {!comment.isDeleted && (
                    <button onClick={() => setReplyingTo(comment._id)}>
                        Reply
                    </button>
                )}
                {!comment.isDeleted && replyingTo === comment._id && (
                    <CommentForm
                        placeholder="Write a reply..."
                        onSubmit={(content) => {
                            onReply(content, comment._id);
                            setReplyingTo(null);
                        }}
                    />
                )}
                {isOwner && !comment.isDeleted && (
                    <button onClick={() => onDelete(comment._id)}>
                        Delete
                    </button>
                )}
                {isOwner && !comment.isDeleted && (
                    <button onClick={() => setEditingId(comment._id)}>
                        Edit
                    </button>
                )}
                {isOwner && !comment.isDeleted && editingId === comment._id && (
                    <CommentForm
                        initialContent={comment.content}
                        onSubmit={(content) => {
                            onEdit(comment._id, content);
                            setEditingId(null);
                        }}
                    />
                )}
                <div style={{ marginLeft: "20px" }}>
                    {replies.map((reply) => renderComment(reply))}
                </div>
            </div>
        );
    };
    return (
    <div>
        {rootComments.map((comment) => renderComment(comment))}
    </div>
    );
}

export default CommentList;