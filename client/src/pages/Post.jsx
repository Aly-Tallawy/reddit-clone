import { useState, useEffect } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import CommentForm from "../components/CommentForm";
import CommentList from "../components/CommentList";
import { useAuth } from "../context/AuthContext";
import { api } from "../api";
import PostCard from "../components/PostCard";
import "../styles/post-detail.css";
import { postDetailTheme } from "./postDetailTheme";
import SummarizeButton from "../components/SummarizeButton";

function Post() {
    const { user } = useAuth();
    const currentUserId = user?._id;
    const location = useLocation();
    const [comments, setComments] = useState([]);
    const [post, setPost] = useState(null);
    const { id } = useParams();
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    useEffect(() => {
        let cancelled = false;

        const fetchData = async () => {
            setLoading(true);
            setLoadError("");
            setError("");
            setPost(null);
            setComments([]);

            try {
                const postData = await api(`/posts/${id}`);
                const commentsData = await api(`/comments/post/${id}`);

                if (!cancelled) {
                    setPost(postData.post);
                    setComments(commentsData);
                }
            } catch (error) {
                if (!cancelled) {
                    setLoadError(
                        error.status === 404
                            ? "Post not found."
                            : "Could not load the post or comments."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };
       fetchData();

        return () => {
            cancelled = true;
        };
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

    const handleVoteChange = (commentId, score, myVote) => {
        setComments((prev) => prev.map((comment) =>
            comment._id === commentId ? { ...comment, score, myVote } : comment
        ));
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
                    ? { ...comment, content: "[deleted]", status: "deleted", authorId: null, score: 0, myVote: 0 }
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
                    ? { ...comment, ...updatedComment }
                    : comment
            )
        );
    } catch (error) {
        setError(error.message);
        throw error;
    }
  };

    useEffect(() => {
        if (!loading && !loadError && location.hash === "#comments") {
            document.getElementById("comments")?.scrollIntoView();
        }
    }, [loading, loadError, location.hash]);

    const commentCount = comments.filter((comment) => comment.status === "active").length;

    return (
        <div className="post-detail" style={postDetailTheme(post?.community)}>
            {loading ? (
                <p className="post-detail-message" role="status">Loading post…</p>
            ) : loadError ? (
                <p className="post-detail-message post-detail-error" role="alert">{loadError}</p>
            ) : (
                <>
                    {post && <PostCard key={post._id} post={post} full commentCount={commentCount} onEdited={setPost} />}
                    {post && <SummarizeButton key={`${post._id}:${post.body}`} postId={post._id} />}
                    <section id="comments" aria-labelledby="comments-heading">
                        <h2 id="comments-heading" className="comments-heading">
                            Comments ({commentCount})
                        </h2>
                        {error && <p className="comments-error" role="alert">{error}</p>}
                        {currentUserId ? (
                            <CommentForm onSubmit={addComment} />
                        ) : (
                            <Link
                                className="comment-form comment-composer-link"
                                to="/login"
                                state={{ from: location, returnOnCancel: true }}
                            >
                                <span className="comment-composer-placeholder">Join the conversation</span>
                            </Link>
                        )}
                        <CommentList
                            comments={comments}
                            onReply={addComment}
                            onDelete={deleteComment}
                            onEdit={editComment}
                            onVoteChange={handleVoteChange}
                            currentUserId={currentUserId}
                        />
                    </section>
                </>
            )}
        </div>
    );
}

export default function PostPage() {
    const { id } = useParams();
    return <Post key={id} />;
}
