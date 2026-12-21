import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useAuth } from "../../context/AuthContext";
import { subscribe } from "../../utils/viewEvents";

const PAGE_SIZE = 10;
export const OWNER_TABS = [
  "saved",
  "history",
  "hidden",
  "upvoted",
  "downvoted",
];

// PostCard and its timeAgo helper belong to Member 3's posts work, which is not
// in this branch yet. Until it returns, timeAgo lives here and PostSummary
// stands in for PostCard. Swap both back for the real import when posts land.
export function timeAgo(date) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date)) / 1000));
  if (seconds < 60) return "just now";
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

function PostSummary({ post }) {
  return (
    <article className="profile-comment">
      <div className="profile-comment-meta">
        {post.community && (
          <Link to={`/r/${post.community.name}`} className="strong">
            r/{post.community.name}
          </Link>
        )}
        <span>•</span>
        <span>posted {timeAgo(post.createdAt)}</span>
      </div>
      <Link to={`/post/${post._id}`} className="profile-comment-post">
        <strong>{post.title}</strong>
      </Link>
    </article>
  );
}

const EMPTY = {
  overview: "hasn't posted or commented yet",
  posts: "hasn't posted yet",
  comments: "hasn't commented yet",
  saved: "You haven't saved anything yet",
  history: "No recently viewed posts",
  hidden: "You haven't hidden anything",
  upvoted: "You haven't upvoted anything yet",
  downvoted: "You haven't downvoted anything yet",
};

const endpointFor = (tab, username) =>
  OWNER_TABS.includes(tab)
    ? `/users/me/lists/${tab}`
    : `/users/${encodeURIComponent(username)}/${tab}`;

function CommentItem({ item, username }) {
  const { user, loading } = useAuth();
  const { post } = item;
  const target = post && {
    pathname: `/post/${post._id}`,
    hash: `#comment-${item._id}`,
  };
  const replyTarget = { ...target, search: "?reply=1" };
  const body = (
    <>
      {item.content && <p className="profile-comment-body">{item.content}</p>}
      {item.imageUrl && (
        <img src={item.imageUrl} alt="Comment attachment" loading="lazy"
          style={{ maxWidth: "100%", maxHeight: 320 }} />
      )}
    </>
  );
  return (
    <article className="profile-comment">
      <div className="profile-comment-meta">
        {post ? (
          <>
            {post.community && (
              <Link to={`/r/${post.community.name}`} className="strong">
                r/{post.community.name}
              </Link>
            )}
            <span>•</span>
            <Link to={target} className="profile-comment-post">
              {post.title}
            </Link>
          </>
        ) : (
          <span className="muted">[deleted post]</span>
        )}
      </div>
      <div className="profile-comment-meta">
        <Link to={`/u/${username}`} className="strong">
          {username}
        </Link>
        <span>commented {timeAgo(item.createdAt)}</span>
        {item.edited && <span>• edited</span>}
      </div>
      {post ? <Link className="profile-comment-link" to={target}>{body}</Link> : body}
      {post && (
        <Link
          to={user || loading ? replyTarget : "/login"}
          state={!user && !loading ? { from: replyTarget, returnOnCancel: true } : undefined}
          className="profile-pill"
        >
          Reply
        </Link>
      )}
    </article>
  );
}

export default function ActivityList({ username, tab }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const load = async (pageToLoad) => {
    const current = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const data = await api(
        `${endpointFor(tab, username)}?page=${pageToLoad}&limit=${PAGE_SIZE}`,
      );
      if (current !== requestId.current) return;
      setItems((old) =>
        pageToLoad === 1 ? data.items : [...old, ...data.items],
      );
      setPage(pageToLoad);
      setHasMore(data.hasMore);
    } catch (err) {
      if (current === requestId.current) setError(err.message);
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    load(1);
    return () => {
      requestId.current++;
    };
  }, []); // the parent remounts this list (key) whenever username or tab changes

  useEffect(() => {
    if (tab !== "saved" && tab !== "hidden") return;
    return subscribe("post-flag", ({ userId, list }) => {
      if (userId === user?._id && list === tab) load(1);
    });
  }, [tab, user?._id]);

  const clearHistory = async () => {
    if (!window.confirm("Clear your viewing history?")) return;
    try {
      await api("/users/me/history", { method: "DELETE" });
      setItems([]);
      setHasMore(false);
    } catch (err) {
      setError(err.message);
    }
  };

  const emptyText = OWNER_TABS.includes(tab)
    ? EMPTY[tab]
    : `u/${username} ${EMPTY[tab]}`;

  return (
    <div className="profile-activity">
      {tab === "history" && items.length > 0 && (
        <div className="profile-activity-tools">
          <button type="button" className="profile-pill" onClick={clearHistory}>
            Clear history
          </button>
        </div>
      )}

      {items.map((item) =>
        item.kind === "comment" ? (
          <CommentItem key={`c-${item._id}`} item={item} username={username} />
        ) : (
          <PostSummary key={`p-${item._id}`} post={item} />
        ),
      )}

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted profile-activity-msg">Loading...</p>}
      {!loading && !error && items.length === 0 && (
        <p className="muted profile-activity-msg">{emptyText}</p>
      )}
      {!loading && hasMore && (
        <div className="profile-activity-more">
          <button
            type="button"
            className="profile-pill"
            onClick={() => load(page + 1)}
          >
            Load more
          </button>
        </div>
      )}
    </div>
  );
}
