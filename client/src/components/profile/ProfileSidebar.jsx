import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../../api";
import { useAuth } from "../../context/AuthContext";
import { useChat } from "../../context/ChatContext";
import FollowListModal from "./FollowListModal";

export function accountAge(createdAt) {
  const days = Math.floor((Date.now() - new Date(createdAt)) / 86400000);
  if (days >= 365) return `${Math.floor(days / 365)} y`;
  if (days >= 30) return `${Math.floor(days / 30)} mo`;
  return `${Math.max(days, 0)} d`;
}

const compact = (n) =>
  Math.abs(n) >= 1000
    ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
    : String(n);

export default function ProfileSidebar({ data, onChange, onEdit }) {
  const { user } = useAuth();
  const { openChatWithUser } = useChat();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showCommunities, setShowCommunities] = useState(false);
  const [followModalTab, setFollowModalTab] = useState(null);
  const [error, setError] = useState("");

  const { user: profile, stats, isFollowing, isOwner } = data;
  const name = profile.displayName || profile.username;

  const toggleFollow = async () => {
    if (!user) return navigate("/login", { state: { from: location } });
    setBusy(true);
    setError("");
    try {
      const res = await api(`/users/${encodeURIComponent(profile.username)}/follow`, {
        method: isFollowing ? "DELETE" : "POST",
      });
      onChange({
        isFollowing: res.isFollowing,
        stats: { ...stats, followers: res.followers ?? stats.followers },
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const startChat = async () => {
    if (!user) return navigate("/login", { state: { from: location } });
    setChatBusy(true);
    setError("");
    try {
      await openChatWithUser(profile.username);
    } catch (err) {
      setError(err.message);
    } finally {
      setChatBusy(false);
    }
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/u/${profile.username}`,
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn't copy the link");
    }
  };

  return (
    <aside className="profile-card">
      <div
        className="profile-banner"
        style={
          profile.bannerUrl
            ? { backgroundImage: `url("${profile.bannerUrl}")` }
            : undefined
        }
      >
        {isOwner && (
          <button
            type="button"
            className="profile-icon-btn"
            onClick={onEdit}
            aria-label="Edit banner"
          >
            🖼
          </button>
        )}
      </div>

      <div className="profile-card-body">
        <h2 className="profile-card-name">{name}</h2>

        <div className="profile-card-actions">
          {isOwner ? (
            <button type="button" className="profile-pill" onClick={onEdit}>
              Edit profile
            </button>
          ) : (
            <>
              <button
                type="button"
                className={`profile-pill ${isFollowing ? "" : "profile-pill-primary"}`}
                onClick={toggleFollow}
                disabled={busy}
              >
                {isFollowing ? "Following" : "Follow"}
              </button>
              <button
                type="button"
                className="profile-pill"
                onClick={startChat}
                disabled={chatBusy}
              >
                {chatBusy ? "..." : "Chat"}
              </button>
            </>
          )}
          <button type="button" className="profile-pill" onClick={share}>
            {copied ? "Link copied" : "↗ Share"}
          </button>
        </div>
        {error && <p className="error">{error}</p>}

        <div className="profile-follow-stats">
          <button
            type="button"
            className="profile-follow-link"
            onClick={() => setFollowModalTab("followers")}
          >
            <strong>{compact(stats.followers)}</strong>{" "}
            {stats.followers === 1 ? "follower" : "followers"}
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="profile-follow-link"
            onClick={() => setFollowModalTab("following")}
          >
            <strong>{compact(stats.following ?? 0)}</strong> following
          </button>
        </div>

        <dl className="profile-stats">
          <div>
            <dt>{compact(stats.karma)}</dt>
            <dd>Karma</dd>
          </div>
          <div>
            <dt>{compact(stats.contributions)}</dt>
            <dd>Contributions</dd>
          </div>
          <div>
            <dt>{accountAge(profile.createdAt)}</dt>
            <dd>Reddit Age</dd>
          </div>
          <div>
            <dt>{stats.activeIn.count}</dt>
            <dd>
              <button
                type="button"
                className="link-btn profile-active-btn"
                onClick={() => setShowCommunities((v) => !v)}
                disabled={stats.activeIn.count === 0}
              >
                Active in {showCommunities ? "⌄" : ">"}
              </button>
            </dd>
          </div>
        </dl>

        {showCommunities && (
          <ul className="profile-communities">
            {stats.activeIn.communities.map((c) => (
              <li key={c}>
                <Link to={`/r/${c}`}>r/{c}</Link>
              </li>
            ))}
          </ul>
        )}

        {profile.bio && (
          <>
            <h3 className="profile-card-heading">About</h3>
            <p className="profile-bio">{profile.bio}</p>
          </>
        )}
      </div>
      {followModalTab && (
        <FollowListModal
          username={profile.username}
          initialTab={followModalTab}
          counts={{
            followers: stats.followers,
            following: stats.following ?? 0,
          }}
          onClose={() => setFollowModalTab(null)}
          onFollowingDelta={(delta) => {
            if (!isOwner) return;
            onChange({
              stats: {
                ...stats,
                following: Math.max((stats.following ?? 0) + delta, 0),
              },
            });
          }}
        />
      )}
    </aside>
  );
}
