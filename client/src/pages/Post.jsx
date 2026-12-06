import { useState, useEffect } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import CommentForm from "../components/CommentForm";
import CommentList from "../components/CommentList";
import { useAuth } from "../context/AuthContext";
import { api } from "../api";
import PostCard from "../components/PostCard";

function Post() {
    const { user } = useAuth();
    const currentUserId = user?._id;
    const location = useLocation();
    const [comments, setComments] = useState([]);
    const [post, setPost] = useState(null);
    const { id } = useParams();
    const [error, setError] = useState("");
    useEffect(() => {
        const fetchPost = async () => {
            try {
                const data = await api(`/posts/${id}`);
                setPost(data.post);
            } catch (error) {
                console.error(error);
            }
        };
     fetchPost();
   }, [id]);

   useEffect(() => {
        const fetchComments = async () => {
            try {
                const data = await api(`/comments/post/${id}`);
                setComments(data);
            } catch (error) {
                console.error(error);
            }
        };

        fetchComments();
    }, [id]);

  const addComment = async (content, parentCommentId = null) => {
    if (!currentUserId) return;
    setError("");
    try {
        const newComment = await api(`/comments/post/${id}`, {
            method: "POST",
            body: { content, parentCommentId }
        });

        setComments((prev) => [...prev, newComment]);
    } catch (error) {
        setError(error.message);
        throw error;
    }
  };

  const deleteComment = async (commentId) => {
    if (!currentUserId) return;
    setError("");
    try {
        await api(`/comments/${commentId}`, {
            method: "DELETE"
        });

        setComments((prev) =>
            prev.map((comment) =>
                comment._id === commentId
                    ? { ...comment, content: "[deleted]", isDeleted: true }
                    : comment
            )
        );
    } catch (error) {
        setError(error.message);
        throw error;
    }
  };
  
  const editComment = async (commentId, newContent) => {
    if (!currentUserId) return;
    setError("");
    try {
        const updatedComment = await api(`/comments/${commentId}`, {
            method: "PATCH",
            body: { content: newContent }
        });

        setComments((prev) =>
            prev.map((comment) =>
                comment._id === commentId
                    ? updatedComment
                    : comment
            )
        );
    } catch (error) {
        setError(error.message);
        throw error;
    }
  };
 return (
    <div className="comments-section">
        {post && <PostCard key={post._id} post={post} full={true} />}
        <h3 className="comments-heading">
            {error && <p className="comments-error">{error}</p>}
            Comments ({comments.filter(comment => !comment.isDeleted).length})
        </h3>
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
