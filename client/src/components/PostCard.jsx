import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import Avatar from "./Avatar";
import MediaGallery from "./MediaGallery";
import MediaUploader from "./MediaUploader";
import VoteButtons from "./VoteButtons";
import { notifyCommunitiesChanged } from "../utils/communityEvents";
import { publish, subscribe } from "../utils/viewEvents";
import "../styles/posts.css";

// compact = "3h ago" (post page), otherwise "3 hr. ago" (feed)
export function timeAgo(date, compact = false) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date)) / 1000));
  if (seconds < 60) return "just now";
  if (compact) {
    const [duration, unit] =
      [
        [31536000, "y"],
        [2592000, "mo"],
        [86400, "d"],
        [3600, "h"],
        [60, "m"],
      ].find(([d]) => seconds >= d) ?? [];
    return unit ? `${Math.floor(seconds / duration)}${unit} ago` : "";
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min. ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr. ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days > 1 ? "s" : ""} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} mo. ago`;
  return `${Math.floor(days / 365)} yr. ago`;
}

function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function CommunityIcon({ community, size = 24 }) {
  if (community?.iconUrl) {
    return (
      <img
        src={community.iconUrl}
        alt=""
        width={size}
        height={size}
        className="post-community-icon"
      />
    );
  }
  return (
    <span
      className="post-community-icon post-community-fallback"
      style={{ width: size, height: size }}
    >
      {community?.name?.[0]?.toUpperCase() || "r"}
    </span>
  );
}

const CommentIcon = () => (
  <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
    <path
      d="M3 4.5h14v9H8l-5 3.5z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);
const ShareIcon = () => (
  <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
    <path
      d="M10 3v10M6 7l4-4 4 4M4 12v5h12v-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
const DotsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="4" cy="10" r="1.6" fill="currentColor" />
    <circle cx="10" cy="10" r="1.6" fill="currentColor" />
    <circle cx="16" cy="10" r="1.6" fill="currentColor" />
  </svg>
);

// Compact view: a small square picture on the right of the row, like Reddit
// Cloudinary can cut a small square (and a still frame from a video) for us
function smallPicture(item) {
  const marker = "/upload/";
  if (!item.url.includes("res.cloudinary.com") || !item.url.includes(marker)) {
    return item.kind === "image" ? item.url : "";
  }
  const square = item.url.replace(marker, `${marker}c_fill,w_112,h_112/`);
  return item.kind === "video" ? square.replace(/\.[a-z0-9]+$/i, ".jpg") : square;
}

function PostThumb({ post }) {
  if (post.status === "removed") return null;

  if (post.type === "link" && post.url) {
    return (
      <a
        href={post.url}
        target="_blank"
        rel="noopener noreferrer"
        className="post-thumb"
        aria-label={`Open link: ${domainOf(post.url)}`}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M8.5 11.5l3-3M9 6l1.5-1.5a3 3 0 014.2 4.2L13 10.5M11 14l-1.5 1.5a3 3 0 01-4.2-4.2L7 9.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </a>
    );
  }

  const first = post.type === "media" && post.media?.[0];
  if (!first) return null; // text posts have no picture

  const src = smallPicture(first);
  return (
    <div className="post-thumb" aria-hidden="true">
      {src && <img src={src} alt="" loading="lazy" />}
      {first.kind === "video" && (
        <span className="post-thumb-play">
          <svg width="12" height="12" viewBox="0 0 20 20">
            <path d="M6 4l11 6-11 6z" fill="currentColor" />
          </svg>
        </span>
      )}
    </div>
  );
}

// Keep an open feed and a post opened in another tab in sync.
const removals = typeof BroadcastChannel === "function"
  ? new BroadcastChannel("post-removals")
  : null;
if (import.meta.hot) import.meta.hot.dispose(() => removals?.close());

export default function PostCard({
  post: initialPost,
  full = false,
  showCommunity = true,
  canModerate = false,
  showHidden = false,
  compact = false,
  onDeleted,
  onRemoved,
  onJoined,
  onEdited,
  commentCount,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [localPost, setPost] = useState(initialPost);
  const post = initialPost.status === "removed" || initialPost.status === "deleted"
    ? initialPost
    : localPost;
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [draftMedia, setDraftMedia] = useState([]);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinedHere, setJoinedHere] = useState(false);
  const [toast, setToast] = useState("");
  const [saved, setSaved] = useState(Boolean(initialPost.saved));
  const [hidden, setHidden] = useState(Boolean(initialPost.hidden));
  const menuRef = useRef(null);

  useEffect(() => subscribe("post-stats", ({ postId, userId, score, myVote, commentCount }) => {
    if (postId !== post._id) return;
    setPost(old => ({
      ...old,
      score: score ?? old.score,
      myVote: userId === user?._id ? myVote ?? old.myVote : old.myVote,
      commentCount: commentCount ?? old.commentCount,
    }));
  }), [post._id, user?._id]);

  useEffect(() => setSaved(Boolean(initialPost.saved)), [initialPost._id, initialPost.saved]);
  useEffect(() => setHidden(Boolean(initialPost.hidden)), [initialPost._id, initialPost.hidden]);
  useEffect(() => subscribe("post-flag", ({ userId, postId, list, value }) => {
    if (userId !== user?._id || postId !== post._id) return;
    if (list === "saved") setSaved(value);
    if (list === "hidden") setHidden(value);
  }), [post._id, user?._id]);

  const isAuthor = Boolean(user && post.author && post.author._id === user._id);
  const isRemoved = post.status === "removed" || post.status === "deleted";
  useEffect(() => {
    if (isRemoved || !removals) return;
    const receive = ({ data }) => {
      if (data !== post._id) return;
      setPost((old) => ({ ...old, status: "removed" }));
      onRemoved?.(data);
    };
    removals.addEventListener("message", receive);
    return () => removals.removeEventListener("message", receive);
  }, [isRemoved, post._id, onRemoved]);
  const canEdit = isAuthor && post.type !== "link" && !isRemoved;
  const canDelete = isAuthor || (canModerate && !isRemoved);
  const postPath = `/post/${post._id}`;
  // the post page passes its own live count of loaded comments
  const shownCommentCount = commentCount ?? post.commentCount ?? 0;
  const canJoin = Boolean(
    user &&
    showCommunity &&
    post.community &&
    !initialPost.joined &&
    !joinedHere,
  );

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e) => {
      if (!menuRef.current?.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2000);
    return () => clearTimeout(id);
  }, [toast]);

  const handleCardClick = (e) => {
    if (full || editing) return;
    if (
      e.target.closest(
        'a, button, input, textarea, video, [role="menu"], [role="dialog"]',
      )
    )
      return;
    navigate(postPath);
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + postPath);
      setToast("Link copied to clipboard");
    } catch {
      setToast("Couldn't copy the link");
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError("");
    try {
      const payload = { body: draft };
      // A caption-only edit should leave the stored attachments untouched.
      if (post.type === "media" && (draftMedia.length !== post.media.length ||
          draftMedia.some((item, index) => item.result !== post.media[index]))) {
        payload.media = draftMedia.map((item) => item.result);
      }
      const data = await api(`/posts/${post._id}`, {
        method: "PATCH",
        body: payload,
      });
      const updated = { ...post, ...data.post };
      setPost(updated);
      onEdited?.(updated);
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleJoin = async () => {
    setJoining(true);
    setError("");
    try {
      await api(
        `/communities/${encodeURIComponent(post.community.name)}/join`,
        {
          method: "POST",
        },
      );
      setJoinedHere(true);
      onJoined?.(post.community._id);
      notifyCommunitiesChanged(); // the sidebar list updates
    } catch (err) {
      // 409 = already a member: treat it as joined
      if (err.status === 409) {
        setJoinedHere(true);
        onJoined?.(post.community._id);
      } else {
        setError(err.message);
      }
    } finally {
      setJoining(false);
    }
  };

  const markRemoved = () => {
    setPost((old) => ({ ...old, status: "removed" }));
    onRemoved?.(post._id);
    removals?.postMessage(post._id);
  };

  const handleDelete = async () => {
    setError("");
    try {
      // the author deletes the post; a moderator removes it through the communities API
      const path = isAuthor
        ? `/posts/${post._id}`
        : `/communities/${encodeURIComponent(post.community.name)}/posts/${post._id}`;
      await api(path, { method: "DELETE" });
      setConfirmingDelete(false);
      if (isAuthor) {
        onDeleted?.(post._id);
      } else {
        // like Reddit, the moderator still sees the post, greyed out
        markRemoved();
      }
    } catch (err) {
      setConfirmingDelete(false);
      setError(err.message);
    }
  };

  // Save / Hide use the profile lists API: PUT adds, DELETE removes.
  // The screen changes first, and goes back if the server says no.
  const toggleFlag = async (list, value, setValue) => {
    const next = !value;
    setValue(next);
    setError("");
    try {
      const result = await api(`/users/me/${list}/${post._id}`, {
        method: next ? "PUT" : "DELETE",
      });
      publish("post-flag", { userId: user._id, postId: post._id, list, value: result[list] });
    } catch (err) {
      setValue(value);
      setError(err.message);
    }
  };
  const toggleSaved = () => toggleFlag("saved", saved, setSaved);
  const toggleHidden = () => toggleFlag("hidden", hidden, setHidden);

  if (hidden && !showHidden && !full) {
    return (
      <article className="post-ui post-card post-hidden-bar">
        <span>Post hidden</span>
        <button className="post-pill" onClick={toggleHidden}>
          Undo
        </button>
      </article>
    );
  }

  const author = post.author ? (
    <Link to={`/u/${post.author.username}`} className="post-author">
      {full && <Avatar user={post.author} size={16} />}
      u/{post.author.username}
    </Link>
  ) : (
    <span className="post-author">[deleted]</span>
  );

  return (
    <article
      className={`post-ui post-card${full ? " post-card-full" : ""}${isRemoved ? " post-card-removed" : ""}${compact ? " post-card-compact" : ""}`}
      onClick={handleCardClick}
    >
      <header className="post-meta">
        {full && (
          <button
            type="button"
            className="post-back"
            aria-label="Go back"
            onClick={() =>
              window.history.state?.idx > 0
                ? navigate(-1)
                : navigate("/", { replace: true })
            }
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M18 10H2m8-8-8 8 8 8"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
        {full && showCommunity && post.community && (
          <Link
            className="post-community-icon"
            to={`/r/${post.community.name}`}
            aria-label={`r/${post.community.name}`}
          >
            {post.community.iconUrl ? (
              <img src={post.community.iconUrl} alt="" />
            ) : (
              post.community.name[0].toUpperCase()
            )}
          </Link>
        )}
        <div className="post-meta-left">
          {showCommunity && post.community ? (
            <Link to={`/r/${post.community.name}`} className="post-community">
              {!full && <CommunityIcon community={post.community} size={20} />}
              r/{post.community.name}
            </Link>
          ) : (
            author
          )}
          <span className="post-dot">•</span>
          <time
            dateTime={post.createdAt}
            title={new Date(post.createdAt).toLocaleString()}
          >
            {timeAgo(post.createdAt, full)}
          </time>
          {post.edited && <span className="post-edited">• Edited</span>}
        </div>

        {full && showCommunity && author}
        <div className="post-meta-right">
          {canJoin && (
            <button
              className="post-join"
              onClick={handleJoin}
              disabled={joining}
            >
              {joining ? "Joining..." : "Join"}
            </button>
          )}
          {user && (
            <div className="post-menu-wrap" ref={menuRef}>
              <button
                className="post-icon-btn"
                aria-label="Post options"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(!menuOpen)}
              >
                <DotsIcon />
              </button>
              {menuOpen && (
                <div className="post-menu" role="menu">
                  <button
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      toggleSaved();
                    }}
                  >
                    {saved ? "Unsave" : "Save"}
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      toggleHidden();
                    }}
                  >
                    {hidden ? "Unhide" : "Hide"}
                  </button>
                  {canEdit && (
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setDraft(post.body);
                        setDraftMedia((post.media ?? []).map((media, index) => ({
                          id: `existing-${index}`,
                          previewUrl: media.url,
                          kind: media.kind,
                          status: "done",
                          result: media,
                        })));
                        setEditing(true);
                      }}
                    >
                      Edit post
                    </button>
                  )}
                  {canDelete && (
                    <button
                      role="menuitem"
                      className="post-menu-danger"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmingDelete(true);
                      }}
                    >
                      {isAuthor ? "Delete" : "Remove post"}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <h2 className="post-title" dir={full ? "auto" : undefined}>
        {full ? (
          post.title
        ) : (
          <Link to={postPath} className="post-title-link">
            {post.title}
          </Link>
        )}
      </h2>

      {isRemoved && <p className="post-removed">[ Removed by moderator ]</p>}

      {compact && <PostThumb post={post} />}

      {post.type === "media" && !editing && !isRemoved && !compact && (
        <MediaGallery media={post.media} full={full} />
      )}

      {post.type === "link" && post.url && !isRemoved && !compact && (
        <a
          href={post.url}
          target="_blank"
          rel="noopener noreferrer"
          className="post-link-chip"
        >
          {domainOf(post.url)} ↗
        </a>
      )}

      {editing && !isRemoved ? (
        <div className="post-edit" inert={saving}>
          {post.type === "media" && (
            <MediaUploader items={draftMedia} onChange={setDraftMedia} />
          )}
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={6}
            maxLength={40000}
            autoFocus
          />
          <div className="post-edit-actions">
            <button
              className="post-btn post-btn-secondary"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
            <button
              className="post-btn post-btn-primary"
              onClick={handleSave}
              disabled={saving || draftMedia.some((item) => item.status !== "done")}
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      ) : (
        post.body &&
        !isRemoved &&
        !compact && (
          <p dir={full ? "auto" : undefined} className={`post-body${full ? "" : " post-body-clamp"}`}>
            {post.body}
          </p>
        )
      )}

      {error && <p className="post-error">{error}</p>}

      <footer className="post-actions">
        {!isRemoved && (
          <VoteButtons
            postId={post._id}
            onPostUnavailable={markRemoved}
            initialScore={post.score}
            initialVote={post.myVote}
          />
        )}

        {full ? (
          <a
            href="#comments"
            className="post-pill"
            aria-label={`${shownCommentCount} comments`}
          >
            <CommentIcon />
            <span>{shownCommentCount}</span>
          </a>
        ) : (
          <Link
            to={`${postPath}#comments`}
            className="post-pill"
            aria-label={`${shownCommentCount} comments`}
          >
            <CommentIcon />
            <span>{shownCommentCount}</span>
          </Link>
        )}

        <button className="post-pill" onClick={handleShare}>
          <ShareIcon />
          <span>Share</span>
        </button>
      </footer>

      {toast && (
        <div className="post-toast" role="status">
          {toast}
        </div>
      )}

      {confirmingDelete && (
        <div
          className="post-ui post-modal-backdrop"
          onClick={(e) => {
            e.stopPropagation();
            setConfirmingDelete(false);
          }}
        >
          <div
            className="post-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`del-${post._id}`}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id={`del-${post._id}`}>
              {isAuthor ? "Delete post?" : "Remove post?"}
            </h3>
            <p>
              {isAuthor
                ? "Once you delete this post, it can't be restored."
                : "The post will be hidden from the community."}
            </p>
            <div className="post-modal-actions">
              <button
                className="post-btn post-btn-secondary"
                onClick={() => setConfirmingDelete(false)}
              >
                Go back
              </button>
              <button
                className="post-btn post-btn-danger"
                onClick={handleDelete}
              >
                {isAuthor ? "Yes, delete" : "Yes, remove"}
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
