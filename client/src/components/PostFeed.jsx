import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import PostCard from "./PostCard";
import "../styles/posts.css";

const PAGE_SIZE = 10;

const SORT_OPTIONS = [
  { value: "hot", label: "Hot" },
  { value: "new", label: "New" },
  { value: "top", label: "Top" },
];

const VIEW_OPTIONS = [
  { value: "card", label: "Card" },
  { value: "compact", label: "Compact" },
];
const VIEW_KEY = "feed-view";

// the reader's last choice is kept in this browser
function readView() {
  try {
    return localStorage.getItem(VIEW_KEY) === "compact" ? "compact" : "card";
  } catch {
    return "card";
  }
}

const TIME_OPTIONS = [
  { value: "hour", label: "Now" },
  { value: "day", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "year", label: "This Year" },
  { value: "all", label: "All Time" },
];

function Dropdown({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onClick = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="feed-dropdown" ref={ref}>
      <button
        className="feed-dropdown-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen(!open)}
      >
        {current?.label}
        <svg width="12" height="12" viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M5 8l5 5 5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {open && (
        <ul className="feed-dropdown-menu" role="listbox">
          <li className="feed-dropdown-title">{label}</li>
          {options.map((o) => (
            <li key={o.value}>
              <button
                role="option"
                aria-selected={o.value === value}
                className={o.value === value ? "selected" : ""}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PostSkeleton() {
  return (
    <div className="post-skeleton" aria-hidden="true">
      <div className="sk sk-meta" />
      <div className="sk sk-title" />
      <div className="sk sk-line" />
      <div className="sk sk-line short" />
      <div className="sk-pills">
        <div className="sk sk-pill" />
        <div className="sk sk-pill" />
        <div className="sk sk-pill" />
      </div>
    </div>
  );
}

export default function PostFeed({ community, canModerate = false }) {
  const { user, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const sort = SORT_OPTIONS.some((o) => o.value === searchParams.get("sort"))
    ? searchParams.get("sort")
    : "hot";
  const t = TIME_OPTIONS.some((o) => o.value === searchParams.get("t"))
    ? searchParams.get("t")
    : "all";
  const feed =
    !community && searchParams.get("feed") === "following"
      ? "following"
      : null;

  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  const requestIdRef = useRef(0);
  const sentinelRef = useRef(null);

  const loadPage = useCallback(
    async (pageToLoad) => {
      const requestId = ++requestIdRef.current;
      setStatus("loading");
      setError("");

      const params = new URLSearchParams({
        sort,
        page: pageToLoad,
        limit: PAGE_SIZE,
      });
      if (sort === "top") params.set("t", t);
      if (community) params.set("community", community);
      if (feed) params.set("feed", feed);

      try {
        const data = await api(`/posts?${params}`);
        if (requestId !== requestIdRef.current) return; // ignore answers to outdated requests

        setPosts((old) => {
          if (pageToLoad === 1) return data.posts;

          const shown = new Set(old.map((p) => p._id));
          return [...old, ...data.posts.filter((p) => !shown.has(p._id))];
        });
        setPage(pageToLoad);
        setHasMore(data.hasMore);
        setStatus("idle");
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        setError(err.message);
        setStatus("error");
      }
    },
    [sort, t, community, feed, user?._id],
  );

  useEffect(() => {
    setPosts([]);
    setHasMore(false);
    if (feed === "following" && !user) {
      setStatus(authLoading ? "loading" : "idle");
      return;
    }
    loadPage(1);
  }, [loadPage, feed, user, authLoading]);

  useEffect(() => {
    if (!hasMore || status !== "idle" || !sentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => entries[0].isIntersecting && loadPage(page + 1),
      { rootMargin: "600px 0px" },
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasMore, status, page, loadPage]);

  const changeSort = (value) => {
    const next = new URLSearchParams(searchParams);
    next.set("sort", value);
    if (value === "top") next.set("t", t);
    else next.delete("t");
    setSearchParams(next);
  };

  const changeTime = (value) => {
    const next = new URLSearchParams(searchParams);
    next.set("t", value);
    setSearchParams(next);
  };

  const [view, setView] = useState(readView);
  const changeView = (value) => {
    setView(value);
    try {
      localStorage.setItem(VIEW_KEY, value);
    } catch {
      // storage can be blocked; the choice still works until the page reloads
    }
  };

  const removePost = (id) => setPosts((old) => old.filter((p) => p._id !== id));

  // a moderator's removal keeps the post in the list, marked removed
  const markRemoved = (id) =>
    setPosts((old) =>
      old.map((p) => (p._id === id ? { ...p, status: "removed" } : p)),
    );

  const markJoined = (communityId) =>
    setPosts((old) =>
      old.map((p) =>
        p.community?._id === communityId ? { ...p, joined: true } : p,
      ),
    );

  const isFirstLoad = status === "loading" && posts.length === 0;

  return (
    <section className="post-ui feed">
      <div className="feed-toolbar">
        <Dropdown
          label="Sort by"
          value={sort}
          options={SORT_OPTIONS}
          onChange={changeSort}
        />
        {sort === "top" && (
          <Dropdown
            label="Top posts from"
            value={t}
            options={TIME_OPTIONS}
            onChange={changeTime}
          />
        )}
        <Dropdown
          label="View"
          value={view}
          options={VIEW_OPTIONS}
          onChange={changeView}
        />
        {user && (
          <Link
            to={
              community
                ? `/submit?community=${encodeURIComponent(community)}`
                : "/submit"
            }
            className="post-btn post-btn-primary feed-create"
          >
            + Create Post
          </Link>
        )}
      </div>

      {posts.map((post) => (
        <div key={post._id}>
          <hr className="feed-divider" />
          <PostCard
            post={post}
            showCommunity={!community}
            canModerate={canModerate}
            compact={view === "compact"}
            onDeleted={removePost}
            onRemoved={markRemoved}
            onJoined={markJoined}
          />
        </div>
      ))}

      {isFirstLoad && [1, 2, 3].map((n) => <PostSkeleton key={n} />)}
      {status === "loading" && posts.length > 0 && <PostSkeleton />}

      {status === "error" && (
        <div className="feed-message">
          <p>Something went wrong: {error}</p>
          <button
            className="post-btn post-btn-secondary"
            onClick={() => loadPage(posts.length ? page + 1 : 1)}
          >
            Try again
          </button>
        </div>
      )}

      {status === "idle" && posts.length === 0 && (
        <div className="feed-message">
          {feed === "following" && !user ? (
            <>
              <p className="feed-empty-title">Log in to see your Following feed</p>
              <Link to="/login" className="post-btn post-btn-primary">
                Log in
              </Link>
            </>
          ) : feed === "following" ? (
            <>
              <p className="feed-empty-title">
                {sort === "top" && t !== "all"
                  ? "No posts from people you follow in this time range"
                  : "No posts from people you follow yet"}
              </p>
              <p className="muted">
                Follow users from their profiles to see their posts here.
              </p>
            </>
          ) : (
            <>
              {/* On a community page, Reddit's own wording (Member 2) */}
              <p className="feed-empty-title">
                {sort === "top" && t !== "all"
                  ? "No posts in this time range"
                  : community
                    ? "This community doesn't have any posts yet"
                    : "No posts yet"}
              </p>
              {community && !(sort === "top" && t !== "all") && (
                <p className="muted">Make one and get this feed started.</p>
              )}
              {community && user && (
                <Link
                  to={`/submit?community=${encodeURIComponent(community)}`}
                  className="post-btn post-btn-primary"
                >
                  Create Post
                </Link>
              )}
            </>
          )}
        </div>
      )}

      <div ref={sentinelRef} className="feed-sentinel" />
    </section>
  );
}