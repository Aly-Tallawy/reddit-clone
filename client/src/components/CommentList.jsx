import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CommentContent, commentText } from "./commentFormatting";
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

function searchCommentIds(comments, query) {
    const term = query.trim().normalize().toLowerCase();
    if (!term) return null;

    const byId = new Map(comments.map(comment => [comment._id, comment]));
    const visible = new Set();
    for (const comment of comments) {
        if (comment.status !== "active" || !commentText(comment.content).normalize().toLowerCase().includes(term)) {
            continue;
        }

        // Hidden ancestors provide context only, never searchable content.
        let current = comment;
        while (current && !visible.has(current._id)) {
            visible.add(current._id);
            current = byId.get(current.parentCommentId);
        }
    }
    return visible;
}

function CommentList({ comments, onReply, onDelete, onEdit, onVoteChange, onRemove, canModerate = false, currentUserId }) {
    const [activeForm, setActiveForm] = useState(null);
    const [collapsedThreads, setCollapsedThreads] = useState(() => new Set());
    const [sortBy, setSortBy] = useState("new");
    const [query, setQuery] = useState("");
    const [collapsedResults, setCollapsedResults] = useState(() => new Set());
    const searchInput = useRef(null);
    const visibleIds = useMemo(() => searchCommentIds(comments, query), [comments, query]);

    const updateSearch = (value) => {
        setQuery(value);
        setCollapsedResults(new Set());
    };

    const clearSearch = () => {
        updateSearch("");
        searchInput.current.focus();
    };

    const threadId = useId();
    const location = useLocation();
    const navigate = useNavigate();

    const targetId = location.hash.match(/^#comment-([\w-]+)$/)?.[1];
    const target = targetId && comments.find(comment => comment._id === targetId);
    const openReply = Boolean(onReply && currentUserId && target?.status === "active"
        && new URLSearchParams(location.search).get("reply") === "1");

    // Run once per navigation, after the thread loads. Votes and edits must
    // not scroll the reader back or reopen a cancelled reply.
    const targetLoaded = Boolean(target);
    useLayoutEffect(() => {
        if (!targetLoaded) return;
        setQuery("");
        setCollapsedThreads(new Set());
        setActiveForm(openReply ? { commentId: targetId, mode: "reply" } : null);
        const frame = requestAnimationFrame(() => {
            const body = document.getElementById(`comment-${targetId}`);
            if (!body) return;
            body.scrollIntoView({ block: "center", inline: "nearest" });
            if (openReply) {
                body.querySelector(".comment-reply-form textarea")?.focus({ preventScroll: true });
            }
        });
        return () => cancelAnimationFrame(frame);
    }, [location.key, targetId, targetLoaded, openReply]);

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
        const setCollapsed = visibleIds ? setCollapsedResults : setCollapsedThreads;
        setCollapsed((previous) => {
            const next = new Set(previous);

            if (next.has(commentId)) {
                next.delete(commentId);
            } else {
                next.add(commentId);
            }

            return next;
        });
    };

    const commentsByParent = useMemo(() => {
        const sortedComments = [...comments].sort((a, b) => {
            if (sortBy === "top") {
                return (b.score ?? 0) - (a.score ?? 0);
            }

            return sortBy === "new"
                ? new Date(b.createdAt) - new Date(a.createdAt)
                : new Date(a.createdAt) - new Date(b.createdAt);
        });
        return Map.groupBy(sortedComments, comment => comment.parentCommentId);
    }, [comments, sortBy]);

    const rootComments = commentsByParent.get(null) ?? [];

    const renderComment = (comment, isReply = false, ancestorHidden = false) => {
        const replies = commentsByParent.get(comment._id) ?? [];
        const isActive = comment.status === "active";
        const authorUsername = isActive ? comment.authorId?.username : null;
        const authorProfilePath = authorUsername
            ? `/u/${encodeURIComponent(authorUsername)}`
            : null;
        const placeholder = comment.status === "removed" ? "[removed by moderator]" : "[deleted]";
        const isOwner = !!currentUserId && comment.authorId?._id === currentUserId;
        // A moderator removes other people's comments; their own they simply delete.
        const canRemove = canModerate && !isOwner && !!onRemove;
        const hasVisibleReplies = replies.some(reply => !visibleIds || visibleIds.has(reply._id));
        const isCollapsed = hasVisibleReplies && (visibleIds ? collapsedResults : collapsedThreads).has(comment._id);
        const filteredOut = visibleIds !== null && !visibleIds.has(comment._id);
        const composerHidden = ancestorHidden || filteredOut || isCollapsed;

        const formMode =
            activeForm?.commentId === comment._id
                ? activeForm.mode
                : null;

        const repliesId = `${threadId}-replies-${comment._id}`;
        const menuId = `${threadId}-actions-${comment._id}`;
        const createdAt = comment.createdAt ? new Date(comment.createdAt) : null;
        const hasTimestamp = createdAt && Number.isFinite(createdAt.getTime());
        const editedAt = isActive && comment.editedAt ? new Date(comment.editedAt) : null;

        return (
            // Keep filtered rows mounted so local votes and form drafts survive a search.
            <div key={comment._id} className="comment-item" hidden={filteredOut}>

                {isReply && (
                    <span className="comment-branch" aria-hidden="true" />
                )}

                <div id={`comment-${comment._id}`} className={isCollapsed ? "comment-body is-collapsed" : "comment-body"}>
                    {authorProfilePath ? (
                        <Link
                            to={authorProfilePath}
                            className="comment-avatar"
                            aria-label={`u/${authorUsername}`}
                        >
                            {comment.authorId?.avatarUrl && (
                                <img
                                    key={comment.authorId.avatarUrl}
                                    src={comment.authorId.avatarUrl}
                                    alt=""
                                    onError={(event) => {
                                        event.currentTarget.hidden = true;
                                    }}
                                />
                            )}
                        </Link>
                    ) : (
                        <span className="comment-avatar" aria-hidden="true" />
                    )}

                    {hasVisibleReplies && !isCollapsed && (
                        <span className="comment-thread-stem" aria-hidden="true" />
                    )}

                    <div className="comment-main">
                        <div className="comment-meta">
                            {authorProfilePath ? (
                                <Link to={authorProfilePath} className="comment-username">
                                    {authorUsername}
                                </Link>
                            ) : (
                                <span className="comment-username">
                                    {!isActive ? placeholder : "Unknown user"}
                                </span>
                            )}

                            {hasTimestamp && (
                                <time
                                    dateTime={createdAt.toISOString()}
                                    title={createdAt.toLocaleString()}
                                >
                                    {formatTimestamp(createdAt)}
                                </time>
                            )}
                            {editedAt && Number.isFinite(editedAt.getTime()) && (
                                <time dateTime={editedAt.toISOString()} title={editedAt.toLocaleString()}>
                                    <i>Edited</i>
                                </time>
                            )}
                        </div>

                        <div className="comment-content" dir="auto">
                            {isActive ? (
                                <>
                                    {comment.content && <CommentContent text={comment.content} />}
                                    {comment.image && formMode !== "edit" && (
                                        <img className="comment-image" src={comment.image.url}
                                            alt="Comment attachment" loading="lazy" />
                                    )}
                                </>
                            ) : placeholder}
                        </div>

                        <div className="comment-actions">
                            {hasVisibleReplies && (
                                <button
                                    type="button"
                                    className="comment-thread-toggle"
                                    aria-label={isCollapsed ? "Expand replies" : "Collapse replies"}
                                    aria-expanded={!isCollapsed}
                                    aria-controls={repliesId}
                                    onClick={() => toggleThread(comment._id)}
                                >
                                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"
                                        fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                                        <circle cx="8" cy="8" r="6.5" />
                                        <path d="M5 8h6" />
                                        {isCollapsed && <path d="M8 5v6" />}
                                    </svg>
                                </button>
                            )}

                            {isActive && (
                                <VoteButtons
                                    commentId={comment._id}
                                    initialScore={comment.score}
                                    initialVote={comment.myVote}
                                    onVoteChange={onVoteChange}
                                />
                            )}

                            {onReply && isActive && (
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

                            {/* Moderator menu (Member 2): only on other people's comments */}
                            {canRemove && isActive && (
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
                                            onClick={async () => {
                                                try {
                                                    await onRemove(comment._id);
                                                } catch (error) {
                                                    // Error is displayed in Post.jsx.
                                                }
                                            }}
                                        >
                                            Remove comment
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>

                        {onReply && !!currentUserId && isActive && formMode === "reply" && (
                            <CommentForm
                                hidden={composerHidden}
                                isReply
                                placeholder={comment.authorId?.username
                                    ? `Reply to u/${comment.authorId.username}`
                                    : "Write a reply..."}
                                submitLabel="Reply"
                                onCancel={() => setActiveForm(null)}
                                onSubmit={async (content, image) => {
                                    await onReply(content, image, comment._id);
                                    setActiveForm(null);
                                }}
                            />
                        )}

                        {isOwner && isActive && formMode === "edit" && (
                            <CommentForm
                                hidden={composerHidden}
                                editing
                                initialContent={comment.content}
                                initialImage={comment.image}
                                placeholder="Edit your comment"
                                submitLabel="Save"
                                onCancel={() => setActiveForm(null)}
                                onSubmit={async (content, removeImage) => {
                                    await onEdit(comment._id, content, removeImage);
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
                        {replies.map((reply) => renderComment(reply, true, composerHidden))}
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
                    <div className="comment-search">
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
                            fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <circle cx="10" cy="10" r="7" />
                            <path d="m15 15 6 6" />
                        </svg>
                        <input
                            ref={searchInput}
                            type="search"
                            dir="auto"
                            aria-label="Search comments"
                            placeholder="Search comments"
                            value={query}
                            onChange={event => updateSearch(event.target.value)}
                            onKeyDown={event => {
                                if (event.key === "Escape" && query) clearSearch();
                            }}
                        />
                        {query && (
                            <button type="button" aria-label="Clear search" onClick={clearSearch}>
                                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"
                                    stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                                    <path d="M4 4l8 8M12 4l-8 8" />
                                </svg>
                            </button>
                        )}
                    </div>
                </div>
            )}

            {visibleIds?.size === 0 && (
                <p className="comments-empty" role="status">No matching comments or replies.</p>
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
