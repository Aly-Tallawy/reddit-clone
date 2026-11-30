import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import CommentForm from "../components/CommentForm";
import CommentList from "../components/CommentList";
import { useAuth } from "../context/AuthContext";

function Post() {
    const { user } = useAuth();
    const currentUserId = user?._id;
    const location = useLocation();
 const [comments, setComments] = useState(() => [
    {
        _id: "1",
        content: "Nice post! Really interesting.",
        username: "Sample_User",
        createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
        parentCommentId: null
    },
    {
        _id: "2",
        content: "I completely agree!",
        username: "Another_User",
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
        parentCommentId: "1"
    }
 ]);

 const addComment = (content, parentCommentId = null) => {
    if (!currentUserId) return;
    const newComment = {
        _id: crypto.randomUUID(),
        authorId: currentUserId,
        username: user.username,
        avatarUrl: user.avatarUrl,
        createdAt: new Date().toISOString(),
        content: content,
        parentCommentId: parentCommentId
    };

    setComments((prev) => [...prev, newComment]);
  };

  const deleteComment = (commentId) => {
    setComments((prev) =>
        prev.map((comment) =>
            currentUserId && comment._id === commentId && comment.authorId === currentUserId && !comment.isDeleted
                ? { ...comment, content: "[deleted]", isDeleted: true }
                : comment
        )
    );
  };
  
  const editComment = (commentId, newContent) => {
    setComments((prev) =>
        prev.map((comment) =>
            currentUserId && comment._id === commentId && comment.authorId === currentUserId && !comment.isDeleted
                ? { ...comment, content: newContent }
                : comment
        )
     );
   };
 return (
    <div className="comments-section">
        {currentUserId ? (
            <CommentForm onSubmit={addComment} />
        ) : (
            <Link className="comment-form comment-composer-link" to="/login" state={{ from: location, returnOnCancel: true }}>
                <span className="comment-composer-placeholder">Join the conversation</span>
            </Link>
        )}
        <CommentList
            comments={comments}
            onReply={addComment}
            onDelete={deleteComment}
            onEdit={editComment}
            currentUserId={currentUserId}
        />
    </div>
  );
}

export default Post;
