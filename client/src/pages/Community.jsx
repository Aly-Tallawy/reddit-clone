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

  const [sortOpen, setSortOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [view, setView] = useState("card"); // "card" or "compact"
  const [toolsOpen, setToolsOpen] = useState(false);
  const [color, setColor] = useState("");
  const [savingColor, setSavingColor] = useState(false);
  const [colorNote, setColorNote] = useState("");

  const [members, setMembers] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [roleBusy, setRoleBusy] = useState(""); // the username being changed
  const [memberNote, setMemberNote] = useState("");

  // Load the community when the page opens, or when the name changes.
  useEffect(() => {
    let active = true;
    setStatus("loading");

    api(`/communities/${encodeURIComponent(name)}`)
      .then((result) => {
        if (!active) return;
        setData(result);
        setColor(result.community.themeColor || "");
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

  const saveColor = async (themeColor) => {
    setSavingColor(true);
    setColorNote("");
    try {
      const result = await api(`/communities/${encodeURIComponent(name)}`, {
        method: "PATCH",
        body: { themeColor },
      });
      setData((prev) => ({ ...prev, community: result.community }));
      setColor(result.community.themeColor || "");
      setColorNote("Saved");
    } catch (err) {
      setColorNote(err.message);
    }
    setSavingColor(false);
  };

  // The member list is private, so only fetch it once Mod tools is opened.
  useEffect(() => {
    if (!toolsOpen || !data?.isModerator) return undefined;
    let active = true;
    setMembersLoading(true);
    setMemberNote("");

    api(`/communities/${encodeURIComponent(name)}/members`)
      .then((result) => {
        if (active) setMembers(result.members);
      })
      .catch((err) => {
        if (active) setMemberNote(err.message);
      })
      .finally(() => {
        if (active) setMembersLoading(false);
      });

    return () => {
      active = false;
    };
  }, [toolsOpen, name, data?.isModerator]);

  const changeRole = async (username, role) => {
    setRoleBusy(username);
    setMemberNote("");
    try {
      await api(
        `/communities/${encodeURIComponent(name)}/members/${encodeURIComponent(username)}`,
        { method: "PATCH", body: { role } },
      );
      // Change the one row instead of fetching the whole list again.
      setMembers((old) =>
        old.map((m) => (m.username === username ? { ...m, role } : m)),
      );
    } catch (err) {
      setMemberNote(err.message);
    }
    setRoleBusy("");
  };

  if (status === "loading") return <p className="c-state">Loading...</p>;
  if (status === "missing") return <p className="c-state">There is no community called r/{name}.</p>;
  if (status === "error")
    return <p className="c-state error">Something went wrong. Please refresh the page.</p>;

  const { community, moderator, isMember, isModerator, isCreator } = data;
  const accent = community.themeColor || DEFAULT_COLOR;
  const memberLabel =
    community.memberCount === 1 ? "1 member" : `${community.memberCount} members`;
  const savedColor = (community.themeColor || "").toUpperCase();
  const swatches = savedColor && !PRESETS.includes(savedColor)
    ? [...PRESETS, savedColor] : PRESETS;
  const created = new Date(community.createdAt).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="community" style={{ "--c-accent": accent }}>
      <div className="c-banner" />

      <header className="c-head">
        <div className="c-icon">{community.name.charAt(0).toUpperCase()}</div>
        <div className="c-titles">
          <h1>r/{community.name}</h1>
          <div className="c-sub">{memberLabel}</div>
        </div>

        <div className="c-headbtns">
          <button className="c-btn" onClick={() => navigate("/submit?community=" + community.name)}>
            + Create Post
          </button>

          {isModerator ? (
            <button className="c-btn" onClick={() => setToolsOpen(!toolsOpen)} aria-expanded={toolsOpen}>
              Mod tools
            </button>
          ) : (
            <button
              className="c-btn solid"
              onClick={toggleMembership}
              disabled={busy}
              title={isMember ? "Click to leave" : "Click to join"}
            >
              {busy ? "..." : isMember ? "Joined" : "Join"}
            </button>
          )}
        </div>
      </header>

      {actionError && <p className="error">{actionError}</p>}

      <div className="c-body">
        <section className="c-feed">
          <div className="c-toolbar">
            <div className="c-menuwrap">
              <button
                className="c-menubtn"
                onClick={() => { setSortOpen(!sortOpen); setViewOpen(false); }}
                aria-haspopup="true"
                aria-expanded={sortOpen}
              >
                {sort === "new" ? "New" : "Top"} <span aria-hidden="true">▾</span>
              </button>
              {sortOpen && (
                <div className="c-menu">
                  <h4>Sort by</h4>
                  <button className={sort === "new" ? "on" : ""} onClick={() => { setSort("new"); setSortOpen(false); }}>New</button>
                  <button className={sort === "top" ? "on" : ""} onClick={() => { setSort("top"); setSortOpen(false); }}>Top</button>
                </div>
              )}
            </div>

            <div className="c-menuwrap">
              <button
                className="c-menubtn"
                onClick={() => { setViewOpen(!viewOpen); setSortOpen(false); }}
                aria-haspopup="true"
                aria-expanded={viewOpen}
                aria-label="Change how posts are shown"
              >
                {view === "card" ? "Card" : "Compact"} <span aria-hidden="true">▾</span>
              </button>
              {viewOpen && (
                <div className="c-menu">
                  <h4>View</h4>
                  <button className={view === "card" ? "on" : ""} onClick={() => { setView("card"); setViewOpen(false); }}>Card</button>
                  <button className={view === "compact" ? "on" : ""} onClick={() => { setView("compact"); setViewOpen(false); }}>Compact</button>
                </div>
              )}
            </div>
          </div>

          {postsLoading && posts.length === 0 && <p className="c-state">Loading posts...</p>}

          {!postsLoading && posts.length === 0 && (
            <div className="c-empty">
              <h2>This community doesn&apos;t have any posts yet</h2>
              <p>Make one and get this feed started.</p>
            </div>
          )}

          {posts.length > 0 && (
            <div>
              {posts.map((post) => {
                const gone = post.status === "removed";
                const author = post.author?.username || "unknown";
                const removeButton =
                  isModerator && !gone ? (
                    <button
                      className="c-remove"
                      onClick={() => removePost(post._id)}
                      disabled={removingId === post._id}
                    >
                      {removingId === post._id ? "Removing..." : "Remove"}
                    </button>
                  ) : isModerator ? (
                    <span className="c-removed-tag">Removed</span>
                  ) : null;

                if (view === "compact") {
                  return (
                    <article key={post._id} className="c-post compact">
                      <div className="c-score">{post.score ?? 0}</div>
                      <div className="c-cmain">
                        <div className={gone ? "c-title gone" : "c-title"}>
                          {gone ? "[removed by moderator]" : post.title}
                        </div>
                        <div className="c-meta">
                          <span className="c-author">u/{author}</span>
                          <span className="c-when">· {timeAgo(post.createdAt)}</span>
                          {gone && <span className="c-chip">Removed</span>}
                        </div>
                      </div>
                      {removeButton}
                    </article>
                  );
                }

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
                      {removeButton}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {hasMore && (
            <button
              className="c-btn c-more"
              onClick={() => loadPosts(sort, page + 1, true)}
              disabled={postsLoading}
            >
              {postsLoading ? "Loading..." : "Load more"}
            </button>
          )}
        </section>

        <aside className="c-side">
          <div className="c-card">
            <h2>{community.name}</h2>
            {community.description && <p className="c-desc">{community.description}</p>}

            <div className="c-fact">Created {created}</div>
            <div className="c-fact">
              Owner {moderator ? `u/${moderator}` : "unknown"}
            </div>

            <div className="c-stats">
              <div>
                <strong>{community.memberCount}</strong>
                <span>Members</span>
              </div>
            </div>
          </div>

          {isModerator && toolsOpen && (
            <>
            <div className="c-card c-tools">
              <h3>Community colour</h3>
              <p>Click a colour to save it. Click the saved colour again to restore the automatic palette.</p>

              <div className="c-swatches">
                {swatches.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={savedColor === preset ? "c-swatch on" : "c-swatch"}
                    style={{ background: preset }}
                    disabled={savingColor}
                    onClick={() => saveColor(savedColor === preset ? "" : preset)}
                    aria-pressed={savedColor === preset}
                    aria-label={savedColor === preset ? "Restore automatic palette" : `Use ${preset}`}
                  />
                ))}
              </div>

              <div className="c-pickrow">
                <input
                  type="color"
                  value={color || DEFAULT_COLOR}
                  disabled={savingColor}
                  onChange={(event) => {
                    setColor(event.target.value);
                    setColorNote("");
                  }}
                  aria-label="Pick a colour"
                />
                <span className="c-hex">{color.toUpperCase() || "Automatic"}</span>
                <button className="c-btn solid c-save" onClick={() => saveColor(color)} disabled={savingColor || !color}>
                  {savingColor ? "Saving..." : "Save"}
                </button>
              </div>

              {colorNote && (
                <p className={colorNote === "Saved" ? "c-note" : "c-note error"}>{colorNote}</p>
              )}
            </div>

            <div className="c-card c-tools">
              <h3>Members</h3>
              <p>
                A moderator can remove posts and comments. Only the owner can
                take that away again.
              </p>

              {membersLoading && <p className="c-note">Loading members...</p>}

              {!membersLoading && members.length > 0 && (
                <ul className="c-members">
                  {members.map((m) => (
                    <li key={m.username} className="c-member">
                      <div className="c-mavatar">
                        {m.username.charAt(0).toUpperCase()}
                      </div>

                      <div className="c-mname">
                        u/{m.username}
                        {m.isCreator && <span className="c-tag owner">Owner</span>}
                        {!m.isCreator && m.role === "moderator" && (
                          <span className="c-tag">Mod</span>
                        )}
                      </div>

                      {!m.isCreator && m.role === "member" && (
                        <button
                          className="c-rolebtn"
                          onClick={() => changeRole(m.username, "moderator")}
                          disabled={roleBusy === m.username}
                        >
                          {roleBusy === m.username ? "..." : "Make moderator"}
                        </button>
                      )}

                      {!m.isCreator && m.role === "moderator" && isCreator && (
                        <button
                          className="c-rolebtn danger"
                          onClick={() => changeRole(m.username, "member")}
                          disabled={roleBusy === m.username}
                        >
                          {roleBusy === m.username ? "..." : "Remove moderator"}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {memberNote && <p className="c-note error">{memberNote}</p>}
            </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
