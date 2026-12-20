import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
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
    const navigate = useNavigate();
    const [comments, setComments] = useState([]);
    // true when the reader moderates this post's community (Member 2's API decides)
    const [canModerate, setCanModerate] = useState(false);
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

    // Ask the communities API whether the reader moderates this community.
    // The server checks again on every removal, so this only shows or hides buttons.
    const communityName = post?.community?.name;
    useEffect(() => {
        if (!currentUserId || !communityName) {
            setCanModerate(false);
            return undefined;
        }
        let active = true;
        api(`/communities/${encodeURIComponent(communityName)}`)
            .then((result) => {
                if (active) setCanModerate(Boolean(result.isModerator));
            })
            .catch(() => {
                if (active) setCanModerate(false);
            });
        return () => {
            active = false;
        };
    }, [currentUserId, communityName]);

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
                    ? { ...comment, content: "[deleted]", status: "deleted", authorId: null, score: 0, myVote: 0 }
                    : comment
            )
        );
    } catch (error) {
        setError(error.message);
        throw error;
    }
  };
  
  // A moderator removes someone's comment: it stays in the thread, marked as removed.
  const removeComment = async (commentId) => {
    if (!currentUserId || !communityName) return;
    setError("");
    try {
        await api(
            `/communities/${encodeURIComponent(communityName)}/comments/${commentId}`,
            { method: "DELETE" }
        );

        setComments((prev) =>
            prev.map((comment) =>
                comment._id === commentId
                    ? { ...comment, content: "[removed by moderator]", status: "removed", authorId: null }
                    : comment
            )
        );
    } catch (error) {
        setError(error.message);
        throw error;
    }
  };

  // PostCard calls this after "Delete" (the author) or "Remove post" (a moderator).
  const handlePostGone = () => {
    if (post.author?._id === currentUserId) {
        navigate(`/r/${communityName}`);
    } else {
        setPost((prev) => ({ ...prev, status: "removed" }));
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
                    {post && (
                        <PostCard
                            key={`${post._id}:${post.status}`}
                            post={post}
                            full
                            commentCount={commentCount}
                            canModerate={canModerate}
                            onEdited={setPost}
                            onDeleted={handlePostGone}
                        />
                    )}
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
                            onRemove={removeComment}
                            canModerate={canModerate}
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