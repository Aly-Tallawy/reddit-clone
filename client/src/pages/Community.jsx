import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import PostFeed from "../components/PostFeed";
import "../styles/Community.css";

const DEFAULT_COLOR = "#FF4500";
const PRESETS = [
  "#FF4500",
  "#0079D3",
  "#1A8917",
  "#7E57C2",
  "#D93A00",
  "#2D3436",
];

export default function Community() {
  const { name } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading"); // loading, ready, missing, error
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const [toolsOpen, setToolsOpen] = useState(false);
  const [color, setColor] = useState(DEFAULT_COLOR);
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
      setData({
        ...data,
        community: result.community,
        isMember: result.isMember,
      });
    } catch (err) {
      setActionError(err.message);
    }
    setBusy(false);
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
  if (status === "missing")
    return <p className="c-state">There is no community called r/{name}.</p>;
  if (status === "error")
    return (
      <p className="c-state error">
        Something went wrong. Please refresh the page.
      </p>
    );

  const { community, moderator, isMember, isModerator, isCreator } = data;
  const accent = community.themeColor || DEFAULT_COLOR;
  const memberLabel =
    community.memberCount === 1
      ? "1 member"
      : `${community.memberCount} members`;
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
          {isModerator ? (
            <button
              className="c-btn"
              onClick={() => setToolsOpen(!toolsOpen)}
              aria-expanded={toolsOpen}
            >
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
        {/* Member 3's feed: votes, media, Hot / New / Top and endless scrolling.
            canModerate shows "Remove post" to this community's moderators. */}
        <div className="c-feed">
          <PostFeed community={community.name} canModerate={isModerator} />
        </div>

        <aside className="c-side">
          <div className="c-card">
            <h2>{community.name}</h2>
            {community.description && (
              <p className="c-desc">{community.description}</p>
            )}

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
                <p>Used on this page, and other pages can use it too.</p>

                <div className="c-swatches">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={
                        color.toUpperCase() === preset
                          ? "c-swatch on"
                          : "c-swatch"
                      }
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
                  <button
                    className="c-btn solid c-save"
                    onClick={saveColor}
                    disabled={savingColor}
                  >
                    {savingColor ? "Saving..." : "Save"}
                  </button>
                </div>

                {colorNote && (
                  <p
                    className={
                      colorNote === "Saved" ? "c-note" : "c-note error"
                    }
                  >
                    {colorNote}
                  </p>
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
                          {m.isCreator && (
                            <span className="c-tag owner">Owner</span>
                          )}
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

                        {!m.isCreator &&
                          m.role === "moderator" &&
                          isCreator && (
                            <button
                              className="c-rolebtn danger"
                              onClick={() => changeRole(m.username, "member")}
                              disabled={roleBusy === m.username}
                            >
                              {roleBusy === m.username
                                ? "..."
                                : "Remove moderator"}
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
