import { useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";
import ActivityList, { OWNER_TABS } from "../components/profile/ActivityList";
import ProfileSidebar from "../components/profile/ProfileSidebar";
import EditProfileModal from "../components/profile/EditProfileModal";
import "../styles/profile.css";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "posts", label: "Posts" },
  { key: "comments", label: "Comments" },
  { key: "saved", label: "Saved" },
  { key: "history", label: "History" },
  { key: "hidden", label: "Hidden" },
  { key: "upvoted", label: "Upvoted" },
  { key: "downvoted", label: "Downvoted" },
];

export default function Profile() {
  const { username } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, loading, updateUser } = useAuth();

  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const isOwner = Boolean(data?.isOwner);
  const requestedTab = searchParams.get("tab") || "overview";
  const tab =
    TABS.some((t) => t.key === requestedTab) &&
    (isOwner || !OWNER_TABS.includes(requestedTab))
      ? requestedTab
      : "overview";
  const editing = isOwner && searchParams.get("edit") === "1";

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    setData(null);
    setError("");

    api(`/users/${encodeURIComponent(username)}`)
      .then((res) => {
        if (!cancelled) {
          setData({ ...res, isOwner: res.isOwner && res.user._id === user?._id });
        }
      })
      .catch((err) => !cancelled && setError(err.message));

    return () => {
      cancelled = true;
    };
  }, [username, user?._id, loading]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: key === "edit" });
  };

  const openEdit = () => setParam("edit", "1");
  const closeEdit = useCallback(() => setParam("edit", null), [searchParams]);

  const handleSaved = (updated) => {
    setData((d) => ({ ...d, user: { ...d.user, ...updated } }));
    updateUser(updated);
    closeEdit();
  };

  if (!loading && error) return <p className="error profile-message">{error}</p>;
  if (loading || !data) return <p className="muted profile-message">Loading...</p>;

  const profile = data.user;
  const visibleTabs = TABS.filter(
    (t) => isOwner || !OWNER_TABS.includes(t.key),
  );

  return (
    <div className="profile-layout">
      <section className="profile-main">
        <header className="profile-head">
          <div className="profile-head-avatar">
            <Avatar user={profile} size={72} />
            {isOwner && (
              <button
                type="button"
                className="profile-icon-btn profile-avatar-edit"
                onClick={openEdit}
                aria-label="Edit avatar"
              >
                ✎
              </button>
            )}
          </div>
          <div>
            <h1 className="profile-name">
              {profile.displayName || profile.username}
            </h1>
            <p className="profile-handle">u/{profile.username}</p>
          </div>
        </header>

        <nav className="profile-tabs" aria-label="Profile sections">
          {visibleTabs.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`profile-tab ${tab === t.key ? "active" : ""}`}
              onClick={() =>
                setParam("tab", t.key === "overview" ? null : t.key)
              }
              aria-current={tab === t.key ? "page" : undefined}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <ActivityList
          key={`${profile.username}-${tab}`}
          username={profile.username}
          tab={tab}
        />
      </section>

      <ProfileSidebar
        data={data}
        onChange={(patch) => setData((d) => ({ ...d, ...patch }))}
        onEdit={openEdit}
      />

      {editing && (
        <EditProfileModal
          profile={profile}
          onClose={closeEdit}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
