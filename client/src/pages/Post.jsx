import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import CommentForm from "../components/CommentForm";
import CommentList from "../components/CommentList";
import { useAuth } from "../context/AuthContext";
import { api } from "../api";
import PostCard from "../components/PostCard";
import "../styles/post-detail.css";
import { postDetailTheme } from "./postDetailTheme";
import { publish, subscribe } from "../utils/viewEvents";
import SummarizeButton from "../components/SummarizeButton";

// info is GET /api/communities/:name, loaded once by Post (null until it arrives).
function CommunityPanel({ name, info }) {
    const community = info?.community;
    // Older answers only had the owner, so fall back to that.
    const moderators = info?.moderators || (info?.moderator ? [info.moderator] : []);
    return (
        <aside className="detail-community" aria-label="About this community">
            <h2><Link to={`/r/${name}`}>r/{name}</Link></h2>
            {community && (
                <>
                    {community.description && <p dir="auto">{community.description}</p>}
                    {community.createdAt && (
                        <div className="detail-created">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                                <rect x="3" y="5" width="18" height="16" rx="3" />
                                <path d="M7 2v6m10-6v6M3 11h18" />
                            </svg>
                            Created {new Date(community.createdAt).toLocaleDateString(undefined, {
                                month: "short", day: "numeric", year: "numeric"
                            })}
                        </div>
                    )}
                    <div className="detail-stats">
                        <div>
                            <strong>{community.memberCount?.toLocaleString() ?? 0}</strong>
                            {community.memberCount === 1 ? "Member" : "Members"}
                        </div>
                        {community.topic && <div><strong>{community.topic}</strong>Topic</div>}
                    </div>
                    {moderators.length > 0 && (
                        <div className="detail-moderator">
                            <h3>{moderators.length === 1 ? "Moderator" : "Moderators"}</h3>
                            {/* every moderator, owner first (Member 2's API sends them in that order) */}
                            {moderators.map((username) => (
                                <div key={username}>
                                    <Link to={`/u/${username}`}>u/{username}</Link>
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}
            <Link className="detail-visit" to={`/r/${name}`}>View community</Link>
        </aside>
    );
}

function Post() {
    const { user } = useAuth();
    const currentUserId = user?._id;
    const location = useLocation();
    const navigate = useNavigate();
    const [comments, setComments] = useState([]);
    // GET /api/communities/:name for this post's community: the side panel shows it,
    // and isModerator (Member 2's API, read from memberships) unlocks the Remove buttons.
    const [communityInfo, setCommunityInfo] = useState(null);
    const canModerate = Boolean(communityInfo?.isModerator);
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

    // One request for both the side panel and the moderator check.
    // It runs again when the reader logs in or out, because isModerator depends on who asks.
    // The server checks again on every removal, so this only shows or hides buttons.
    const communityName = post?.community?.name;
    useEffect(() => {
        if (!communityName) return undefined;
        let active = true;
        let latestColor;
        const unsubscribe = subscribe("community-theme", ({ communityId, themeColor }) => {
            if (communityId !== post.community._id) return;
            latestColor = themeColor;
            setCommunityInfo(prev => ({
                ...prev, community: { ...(prev?.community ?? post.community), themeColor }
            }));
        });
        setCommunityInfo(null);
        api(`/communities/${encodeURIComponent(communityName)}`)
            .then((result) => {
                if (!active) return;
                if (latestColor !== undefined) result.community.themeColor = latestColor;
                setCommunityInfo(result);
            })
            .catch(() => {
                // The post stays usable with just the community link.
            });
        return () => {
            active = false;
            unsubscribe();
        };
    }, [currentUserId, communityName]);

    // History: a logged-in reader who opens a post adds it to Profile > History
    // and to the "Recent posts" box. Best effort: a failure never bothers the reader.
    const loadedPostId = post?._id;
    useEffect(() => {
        if (!currentUserId || !loadedPostId) return;
        api(`/users/me/history/${loadedPostId}`, { method: "PUT" }).catch(() => {});
    }, [currentUserId, loadedPostId]);

  const addComment = async (content, image, parentCommentId = null) => {
    if (!currentUserId) return;
    setError("");
    try {
        const newComment = await api(`/comments/post/${id}`, {
            method: "POST",
            body: { content, image, parentCommentId }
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
                    ? { ...comment, image: undefined, content: "[deleted]", status: "deleted", authorId: null, score: 0, myVote: 0 }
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
                    ? { ...comment, image: undefined, content: "[removed by moderator]", status: "removed", authorId: null }
                    : comment
            )
        );
    } catch (error) {
        setError(error.message);
        throw error;
    }
  };

  const handlePostRemoved = () => {
    setPost((prev) => ({ ...prev, status: "removed" }));
  };

  const editComment = async (commentId, newContent, removeImage) => {
    if (!currentUserId) return;
    setError("");
    try {
        const updatedComment = await api(`/comments/${commentId}`, {
            method: "PATCH",
            body: { content: newContent, removeImage }
        });

        setComments((prev) =>
            prev.map((comment) =>
                comment._id === commentId
                    ? { ...comment, ...updatedComment, image: updatedComment.image }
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
    useEffect(() => {
        if (loadedPostId && !loading) {
            publish("post-stats", { postId: loadedPostId, commentCount });
        }
    }, [loadedPostId, loading, commentCount]);

    return (
        <div className="post-detail" style={postDetailTheme(communityInfo?.community ?? post?.community)}>
          <div className="detail-thread">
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
                            onDeleted={() => navigate(`/r/${communityName}`)}
                            onRemoved={handlePostRemoved}
                        />
                    )}
                    {post && post.status !== "removed" && <SummarizeButton key={`${post._id}:${post.body}`} postId={post._id} />}
                    <section id="comments" aria-labelledby="comments-heading">
                        <h2 id="comments-heading" className="comments-heading">
                            Comments ({commentCount})
                        </h2>
                        {error && <p className="comments-error" role="alert">{error}</p>}
                        {post?.status !== "removed" && (currentUserId ? (
                            <CommentForm onSubmit={addComment} />
                        ) : (
                            <Link
                                className="comment-form comment-composer-link"
                                to="/login"
                                state={{ from: location, returnOnCancel: true }}
                            >
                                <span className="comment-composer-placeholder">Join the conversation</span>
                            </Link>
                        ))}
                        <CommentList
                            comments={comments}
                            onReply={post?.status === "removed" ? undefined : addComment}
                            onDelete={deleteComment}
                            onEdit={editComment}
                            onVoteChange={handleVoteChange}
                            onRemove={removeComment}
                            canModerate={canModerate}
                            currentUserId={currentUserId}
                        />
                    </section>
                </>
            )}
          </div>
          {post?.community?.name && <CommunityPanel key={post.community.name} name={post.community.name} info={communityInfo} />}
        </div>
    );
}

export default function PostPage() {
    const { id } = useParams();
    return <Post key={id} />;
}
