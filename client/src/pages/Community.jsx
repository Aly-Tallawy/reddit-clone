import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import PostFeed from "../components/PostFeed";
import { notifyCommunitiesChanged } from "../utils/communityEvents";
import { UPLOAD_RULES, uploadToCloudinary } from "../utils/upload";
import "../styles/Community.css";

const DEFAULT_COLOR = "#FF4500";
const PRESETS = ["#FF4500", "#0079D3", "#1A8917", "#7E57C2", "#D93A00", "#2D3436"];

const PencilIcon = () => (
  <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
    <path
      d="M13.5 3.5l3 3L7 16H4v-3z M11.5 5.5l3 3"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);

// The pencil on the logo or the banner: a small menu with Upload and Remove.
// "slot" is "icon" or "banner"; the parent does the actual upload and save.
function ImageEditor({ slot, label, hasImage, busy, onPick, onRemove }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const fileRef = useRef(null);

  // Close the menu on a click outside it, or on Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => !wrapRef.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={`c-edit c-edit-${slot}`} ref={wrapRef}>
      <button
        type="button"
        className="c-pencil"
        onClick={() => setOpen(!open)}
        disabled={busy}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Edit ${label}`}
        title={`Edit ${label}`}
      >
        <PencilIcon />
      </button>

      {open && (
        <div className="c-editmenu" role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              fileRef.current.click(); // opens the computer's file picker
            }}
          >
            Upload {label}
          </button>
          {hasImage && (
            <button
              type="button"
              role="menuitem"
              className="danger"
              onClick={() => {
                setOpen(false);
                onRemove();
              }}
            >
              Remove {label}
            </button>
          )}
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept={UPLOAD_RULES[`community-${slot}`].accept}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // so picking the same file again still works
          if (file) onPick(file);
        }}
      />
    </div>
  );
}

export default function Community() {
  const { name } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading"); // loading, ready, missing, error
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const [toolsOpen, setToolsOpen] = useState(false);
  const [color, setColor] = useState("");
  const [savingColor, setSavingColor] = useState(false);
  const [colorNote, setColorNote] = useState("");

  // Logo and banner uploads: which one is busy, its progress, and any error.
  const [imageBusy, setImageBusy] = useState(""); // "", "icon" or "banner"
  const [imageProgress, setImageProgress] = useState(0);
  const [imageNote, setImageNote] = useState("");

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
      notifyCommunitiesChanged(); // the sidebar list updates
    } catch (err) {
      setActionError(err.message);
    }
    setBusy(false);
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
      notifyCommunitiesChanged(); // the sidebar icon takes the new colour
      setColorNote("Saved");
    } catch (err) {
      setColorNote(err.message);
    }
    setSavingColor(false);
  };

  // 1. upload the file to Cloudinary (Member 3's helper, signed by our server)
  // 2. save it on the community; the server checks it really came from our account.
  // file = null removes the picture instead.
  const saveImage = async (slot, file) => {
    setImageBusy(slot);
    setImageProgress(0);
    setImageNote("");
    try {
      const uploaded = file
        ? await uploadToCloudinary(file, `community-${slot}`, setImageProgress)
        : null;
      const result = await api(`/communities/${encodeURIComponent(name)}`, {
        method: "PATCH",
        body: {
          [slot]: uploaded ? { url: uploaded.url, publicId: uploaded.publicId } : null,
        },
      });
      setData((prev) => ({ ...prev, community: result.community }));
      if (slot === "icon") notifyCommunitiesChanged(); // the sidebar shows the logo
    } catch (err) {
      setImageNote(err.message);
    }
    setImageBusy("");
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
      <div className="c-banner">
        {community.bannerUrl && <img src={community.bannerUrl} alt="" />}
        {imageBusy === "banner" && (
          <span className="c-uploading">Uploading {imageProgress}%</span>
        )}
        {isModerator && (
          <ImageEditor
            slot="banner"
            label="banner"
            hasImage={Boolean(community.bannerUrl)}
            busy={Boolean(imageBusy)}
            onPick={(file) => saveImage("banner", file)}
            onRemove={() => saveImage("banner", null)}
          />
        )}
      </div>

      <header className="c-head">
        <div className="c-iconwrap">
          <div className="c-icon">
            {community.iconUrl ? (
              <img src={community.iconUrl} alt="" />
            ) : (
              community.name.charAt(0).toUpperCase()
            )}
            {imageBusy === "icon" && (
              <span className="c-uploading">{imageProgress}%</span>
            )}
          </div>
          {isModerator && (
            <ImageEditor
              slot="icon"
              label="logo"
              hasImage={Boolean(community.iconUrl)}
              busy={Boolean(imageBusy)}
              onPick={(file) => saveImage("icon", file)}
              onRemove={() => saveImage("icon", null)}
            />
          )}
        </div>
        <div className="c-titles">
          <h1>r/{community.name}</h1>
          <div className="c-sub">{memberLabel}</div>
        </div>

        <div className="c-headbtns">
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
      {imageNote && <p className="error c-imagenote">{imageNote}</p>}

      <div className="c-body">
        {/* Member 3's feed: votes, media, Hot / New / Top and endless scrolling.
            canModerate shows "Remove post" to this community's moderators. */}
        <div className="c-feed">
          <PostFeed community={community.name} canModerate={isModerator} />
        </div>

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