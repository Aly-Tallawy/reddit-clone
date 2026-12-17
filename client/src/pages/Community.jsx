import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import "../styles/Community.css";

const DEFAULT_COLOR = "#FF4500";
const PRESETS = ["#FF4500", "#0079D3", "#1A8917", "#7E57C2", "#D93A00", "#2D3436"];
const PAGE_SIZE = 10;

// "5m", "3h", "2d" from a date the server sent.
function timeAgo(iso) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 60) return `${Math.max(minutes, 1)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export default function Community() {
  const { name } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading"); // loading, ready, missing, error
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const [posts, setPosts] = useState([]);
  const [sort, setSort] = useState("new"); // "new" or "top"
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [postsLoading, setPostsLoading] = useState(true);
  const [removingId, setRemovingId] = useState("");

  const [toolsOpen, setToolsOpen] = useState(false);
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [savingColor, setSavingColor] = useState(false);
  const [colorNote, setColorNote] = useState("");

  // Load the community when the page opens, or when the name changes.
  useEffect(() => {
    let active = true;
    setStatus("loading");

    api(`/communities/${encodeURIComponent(name)}`)
      .then((result) => {
        if (!active) return;
        setData(result);
        setColor(result.community.themeColor || DEFAULT_COLOR);
        setStatus("ready");
      })
      .catch((err) => {
        if (!active) return;
        setStatus(err.status === 404 ? "missing" : "error");
      });

    return () => {
      active = false;
    };
  }, [name]);

  // Member 3's posts API. Until it is merged the call fails, and an empty
  // community looks exactly the same, so there is nothing fake to remove.
  const loadPosts = async (sortValue, pageNumber, append) => {
    setPostsLoading(true);
    try {
      const result = await api(
        `/posts?community=${encodeURIComponent(name)}&sort=${sortValue}&page=${pageNumber}&limit=${PAGE_SIZE}`,
      );
      setPosts((old) => (append ? [...old, ...result.posts] : result.posts));
      setHasMore(Boolean(result.hasMore));
      setPage(pageNumber);
    } catch {
      setPosts([]);
      setHasMore(false);
    }
    setPostsLoading(false);
  };

  useEffect(() => {
    loadPosts(sort, 1, false);
  }, [name, sort]);

  const toggleMembership = async () => {
    if (!user) return navigate("/login");
    setBusy(true);
    setActionError("");
    const action = data.isMember ? "leave" : "join";
    try {
      const result = await api(
        `/communities/${encodeURIComponent(name)}/${action}`,
        { method: "POST" },
      );
      setData({ ...data, community: result.community, isMember: result.isMember });
    } catch (err) {
      setActionError(err.message);
    }
    setBusy(false);
  };

  const removePost = async (postId) => {
    setRemovingId(postId);
    setActionError("");
    try {
      await api(
        `/communities/${encodeURIComponent(name)}/posts/${postId}`,
        { method: "DELETE" },
      );
      // Soft removal: keep the row and mark it, the way Reddit does.
      setPosts((old) =>
        old.map((p) => (p._id === postId ? { ...p, status: "removed" } : p)),
      );
    } catch (err) {
      setActionError(err.message);
    }
    setRemovingId("");
  };

  const saveColor = async () => {
    setSavingColor(true);
    setColorNote("");
    try {
      const result = await api(`/communities/${encodeURIComponent(name)}`, {
        method: "PATCH",
        body: { themeColor: color },
      });
      setData({ ...data, community: result.community });
      setColorNote("Saved");
    } catch (err) {
      setColorNote(err.message);
    }
    setSavingColor(false);
  };

  if (status === "loading") return <p className="c-state">Loading...</p>;
  if (status === "missing") return <p className="c-state">There is no community called r/{name}.</p>;
  if (status === "error")
    return <p className="c-state error">Something went wrong. Please refresh the page.</p>;

  const { community, moderator, isMember, isModerator } = data;
  const accent = community.themeColor || DEFAULT_COLOR;
  const members = community.memberCount === 1 ? "1 member" : `${community.memberCount} members`;

  return (
    <div className="community" style={{ "--c-accent": accent }}>
      <div className="c-banner" />

      <header className="c-head">
        <div className="c-icon">{community.name.charAt(0).toUpperCase()}</div>
        <div className="c-titles">
          <h1>{community.name}</h1>
          <div className="c-sub">r/{community.name} · {members}</div>
        </div>

        {isModerator ? (
          <>
            <span className="c-badge">You moderate this community</span>
            <button
              className="c-modtools"
              onClick={() => setToolsOpen(!toolsOpen)}
              aria-expanded={toolsOpen}
            >
              Mod tools
            </button>
          </>
        ) : (
          <button
            className="c-join"
            onClick={toggleMembership}
            disabled={busy}
            title={isMember ? "Click to leave" : "Click to join"}
          >
            {busy ? "..." : isMember ? "Joined" : "Join"}
          </button>
        )}
      </header>

      {actionError && <p className="error">{actionError}</p>}

      <div className="c-body">
        <section className="c-feed">
          <div className="c-sortbar">
            <button className={sort === "new" ? "on" : ""} onClick={() => setSort("new")}>New</button>
            <button className={sort === "top" ? "on" : ""} onClick={() => setSort("top")}>Top</button>
            {posts.length > 0 && <span className="c-count">{posts.length} posts</span>}
          </div>

          {postsLoading && posts.length === 0 && <p className="c-state">Loading posts...</p>}

          {!postsLoading && posts.length === 0 && (
            <div className="c-empty">
              <h2>This community doesn&apos;t have any posts yet</h2>
              <p>Make one and get this feed started.</p>
            </div>
          )}

          {posts.length > 0 && (
            <div className="c-posts">
              {posts.map((post) => {
                const gone = post.status === "removed";
                const author = post.author?.username || "unknown";
                return (
                  <article key={post._id} className="c-post">
                    <div className="c-meta">
                      <div className="c-avatar">{author.charAt(0).toUpperCase()}</div>
                      <span className="c-author">u/{author}</span>
                      <span className="c-when">· {timeAgo(post.createdAt)}</span>
                      {gone && <span className="c-chip">Removed</span>}
                    </div>

                    <div className={gone ? "c-title gone" : "c-title"}>
                      {gone ? "[removed by moderator]" : post.title}
                    </div>

                    <div className="c-actions">
                      <span className="c-pill">▲ {post.score ?? 0} ▼</span>
                      <span className="c-pill">{post.commentCount ?? 0} comments</span>

                      {isModerator && !gone && (
                        <button
                          className="c-remove"
                          onClick={() => removePost(post._id)}
                          disabled={removingId === post._id}
                        >
                          {removingId === post._id ? "Removing..." : "Remove"}
                        </button>
                      )}
                      {isModerator && gone && <span className="c-removed-tag">Removed</span>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {hasMore && (
            <button
              className="c-more"
              onClick={() => loadPosts(sort, page + 1, true)}
              disabled={postsLoading}
            >
              {postsLoading ? "Loading..." : "Load more"}
            </button>
          )}
        </section>

        <aside className="c-side">
          <div className="c-card">
            <div className="c-card-head">About community</div>
            <div className="c-card-body">
              {community.description && <p>{community.description}</p>}

              <div className="c-stats">
                <div>
                  <strong>{community.memberCount}</strong>
                  <span>Members</span>
                </div>
              </div>

              <div className="c-fact">
                Created {new Date(community.createdAt).toLocaleDateString()}
              </div>
              <div className="c-fact">
                Moderator {moderator ? `u/${moderator}` : "unknown"}
              </div>

              <button className="c-create" onClick={() => navigate("/submit?community=" + community.name)}>
                Create post
              </button>
            </div>
          </div>

          {isModerator && toolsOpen && (
            <div className="c-card c-card-body c-tools">
              <h3>Community colour</h3>
              <p>This colour is used on this page, and other pages can use it too.</p>

              <div className="c-swatches">
                {PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={color.toUpperCase() === preset ? "c-swatch on" : "c-swatch"}
                    style={{ background: preset }}
                    onClick={() => setColor(preset)}
                    aria-label={`Use ${preset}`}
                  />
                ))}
              </div>

              <div className="c-pickrow">
                <input
                  type="color"
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  aria-label="Pick a colour"
                />
                <span className="c-hex">{color.toUpperCase()}</span>
                <button className="c-save" onClick={saveColor} disabled={savingColor}>
                  {savingColor ? "Saving..." : "Save"}
                </button>
              </div>

              {colorNote && (
                <p className={colorNote === "Saved" ? "c-note" : "c-note error"}>{colorNote}</p>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
