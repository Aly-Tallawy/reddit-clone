import { useId, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import CommentForm from "./CommentForm";
import VoteButtons from "./VoteButtons";
import "../styles/comments.css";

const relativeTime = new Intl.RelativeTimeFormat("en", {
    numeric: "auto",
    style: "narrow"
});

const timestampUnits = [
    ["year", 31536000],
    ["month", 2592000],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
];

function formatTimestamp(date) {
    const secondsAgo = Math.max(0, (Date.now() - date.getTime()) / 1000);
    const unit = timestampUnits.find(([, seconds]) => secondsAgo >= seconds);
    return unit
        ? relativeTime.format(-Math.floor(secondsAgo / unit[1]), unit[0])
        : "just now";
}

function CommentList({ comments, onReply, onDelete, onEdit, currentUserId }) {
    const [activeForm, setActiveForm] = useState(null);
    const [collapsedThreads, setCollapsedThreads] = useState(() => new Set());
    const [sortBy, setSortBy] = useState("new");

    const threadId = useId();
    const location = useLocation();
    const navigate = useNavigate();

    const startReply = (commentId) => {
        if (!currentUserId) {
            navigate("/login", {
                state: { from: location, returnOnCancel: true }
            });
            return;
        }

        setActiveForm({ commentId, mode: "reply" });
    };

    const toggleThread = (commentId) => {
        setCollapsedThreads((previous) => {
            const next = new Set(previous);

            if (next.has(commentId)) {
                next.delete(commentId);
            } else {
                next.add(commentId);
            }

            return next;
        });
    };

    const sortedComments = [...comments].sort((a, b) => {
        if (sortBy === "top") {
            return (b.score ?? 0) - (a.score ?? 0);
        }

        return sortBy === "new"
            ? new Date(b.createdAt) - new Date(a.createdAt)
            : new Date(a.createdAt) - new Date(b.createdAt);
    });

    const commentsByParent = Map.groupBy(
        sortedComments,
        (comment) => comment.parentCommentId
    );

    const rootComments = commentsByParent.get(null) ?? [];

    const renderComment = (comment, isReply = false) => {
        const replies = commentsByParent.get(comment._id) ?? [];
        const isActive = comment.status === "active";
        const placeholder = comment.status === "removed" ? "[removed by moderator]" : "[deleted]";
        const isOwner = !!currentUserId && comment.authorId?._id === currentUserId;
        const isCollapsed = collapsedThreads.has(comment._id);

        const formMode =
            activeForm?.commentId === comment._id
                ? activeForm.mode
                : null;

        const repliesId = `${threadId}-replies-${comment._id}`;
        const menuId = `${threadId}-actions-${comment._id}`;
        const createdAt = comment.createdAt ? new Date(comment.createdAt) : null;
        const hasTimestamp = createdAt && Number.isFinite(createdAt.getTime());

        return (
            <div key={comment._id} className="comment-item">

                {isReply && (
                    <span className="comment-branch" aria-hidden="true" />
                )}

                <div className="comment-body">
                    <span className="comment-avatar" aria-hidden="true">
                        {isActive && comment.authorId?.avatarUrl && (
                            <img
                                key={comment.authorId.avatarUrl}
                                src={comment.authorId.avatarUrl}
                                alt=""
                                onError={(event) => {
                                    event.currentTarget.hidden = true;
                                }}
                            />
                        )}
                    </span>

                    {replies.length > 0 && !isCollapsed && (
                        <span className="comment-thread-stem" aria-hidden="true" />
                    )}

                    <div className="comment-main">
                        <div className="comment-meta">
                            <span className="comment-username">
                                {!isActive
                                    ? placeholder
                                    : comment.authorId?.username || "Unknown user"}
                            </span>

                            {hasTimestamp && (
                                <time
                                    dateTime={createdAt.toISOString()}
                                    title={createdAt.toLocaleString()}
                                >
                                    {formatTimestamp(createdAt)}
                                </time>
                            )}
                        </div>

                        <p className="comment-content">
                            {isActive ? comment.content : placeholder}
                        </p>

                        <div className="comment-actions">
                            {replies.length > 0 && (
                                <button
                                    type="button"
                                    className="comment-thread-toggle"
                                    aria-label={isCollapsed ? "Expand replies" : "Collapse replies"}
                                    aria-expanded={!isCollapsed}
                                    aria-controls={repliesId}
                                    onClick={() => toggleThread(comment._id)}
                                >
                                    <span aria-hidden="true">
                                        {isCollapsed ? "+" : "−"}
                                    </span>
                                </button>
                            )}

                            {isActive && (
                                <VoteButtons
                                    commentId={comment._id}
                                    initialScore={comment.score}
                                    initialVote={comment.myVote}
                                />
                            )}

                            {isActive && (
                                <button
                                    type="button"
                                    className="comment-action"
                                    onClick={() => startReply(comment._id)}
                                >
                                    <span
                                        className="comment-reply-icon"
                                        aria-hidden="true"
                                    />
                                    Reply
                                </button>
                            )}

                            {isOwner && isActive && (
                                <>
                                    <button
                                        type="button"
                                        className="comment-action comment-more"
                                        popoverTarget={menuId}
                                        aria-label="More comment actions"
                                    >
                                        <span aria-hidden="true">⋯</span>
                                    </button>

                                    <div
                                        className="comment-menu"
                                        id={menuId}
                                        popover="auto"
                                        aria-label="Comment actions"
                                    >
                                        <button
                                            type="button"
                                            popoverTarget={menuId}
                                            popoverTargetAction="hide"
                                            onClick={() =>
                                                setActiveForm({
                                                    commentId: comment._id,
                                                    mode: "edit"
                                                })
                                            }
                                        >
                                            Edit
                                        </button>

                                        <button
                                            type="button"
                                            popoverTarget={menuId}
                                            popoverTargetAction="hide"
                                            onClick={async () => {
                                                try {
                                                    await onDelete(comment._id);
                                                } catch (error) {
                                                    // Error is displayed in Post.jsx.
                                                }
                                            }}
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>

                        {!!currentUserId && isActive && formMode === "reply" && (
                            <CommentForm
                                placeholder="Write a reply..."
                                submitLabel="Reply"
                                onCancel={() => setActiveForm(null)}
                                onSubmit={async (content) => {
                                    await onReply(content, comment._id);
                                    setActiveForm(null);
                                }}
                            />
                        )}

                        {isOwner && isActive && formMode === "edit" && (
                            <CommentForm
                                initialContent={comment.content}
                                placeholder="Edit your comment"
                                submitLabel="Save"
                                onCancel={() => setActiveForm(null)}
                                onSubmit={async (content) => {
                                    await onEdit(comment._id, content);
                                    setActiveForm(null);
                                }}
                            />
                        )}
                    </div>
                </div>

                {replies.length > 0 && (
                    <div
                        id={repliesId}
                        className="comment-replies"
                        hidden={isCollapsed}
                    >
                        {replies.map((reply) => renderComment(reply, true))}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="comment-list">

            {comments.length > 0 && (
                <div className="comment-sort">
                    <label htmlFor="comment-sort">Sort by: </label>
                    <select
                        id="comment-sort"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                    >
                        <option value="new">New</option>
                        <option value="old">Old</option>
                        <option value="top">Top</option>
                    </select>
                </div>
            )}

            {comments.length === 0 ? (
                <p className="comments-empty">
                    No comments yet. Be the first to share your thoughts!
                </p>
            ) : (
                rootComments.map((comment) => renderComment(comment))
            )}

        </div>
    );
}

export default CommentList;
