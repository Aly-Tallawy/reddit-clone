import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../../api";
import { useAuth } from "../../context/AuthContext";
import Avatar from "../Avatar";

export default function FollowListModal({
  username,
  initialTab = "followers",
  counts,
  onClose,
  onFollowingDelta,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [users, setUsers] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [busyIds, setBusyIds] = useState(() => new Set());

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    setUsers([]);
    setPage(1);
    setHasMore(false);

    api(`/users/${encodeURIComponent(username)}/${activeTab}?page=1&limit=20`)
      .then((res) => {
        if (cancelled) return;
        setUsers(res.users || []);
        setHasMore(Boolean(res.hasMore));
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [username, activeTab, user?._id]);

  const loadMore = async () => {
    const nextPage = page + 1;
    setLoadingMore(true);
    setError("");
    try {
      const res = await api(
        `/users/${encodeURIComponent(username)}/${activeTab}?page=${nextPage}&limit=20`,
      );
      setUsers((prev) => {
        const seen = new Set(prev.map((u) => u._id));
        return [...prev, ...(res.users || []).filter((u) => !seen.has(u._id))];
      });
      setPage(nextPage);
      setHasMore(Boolean(res.hasMore));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleFollow = async (targetUser) => {
    if (!user) {
      onClose();
      navigate("/login", { state: { from: location } });
      return;
    }

    setBusyIds((prev) => new Set(prev).add(targetUser._id));
    setError("");
    const wasFollowing = targetUser.isFollowing;

    try {
      const res = await api(
        `/users/${encodeURIComponent(targetUser.username)}/follow`,
        { method: wasFollowing ? "DELETE" : "POST" },
      );
      setUsers((prev) =>
        prev.map((u) =>
          u._id === targetUser._id ? { ...u, isFollowing: res.isFollowing } : u,
        ),
      );
      if (res.isFollowing !== wasFollowing) {
        onFollowingDelta?.(res.isFollowing ? 1 : -1);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(targetUser._id);
        return next;
      });
    }
  };

  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="modal-card follow-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`u/${username} connections`}
      >
        <div className="modal-head">
          <h2>u/{username}</h2>
          <button
            type="button"
            className="profile-icon-btn"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="follow-modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "followers"}
            className={`profile-tab${activeTab === "followers" ? " active" : ""}`}
            onClick={() => setActiveTab("followers")}
          >
            Followers ({counts?.followers ?? 0})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "following"}
            className={`profile-tab${activeTab === "following" ? " active" : ""}`}
            onClick={() => setActiveTab("following")}
          >
            Following ({counts?.following ?? 0})
          </button>
        </div>

        {error && <p className="error">{error}</p>}

        <div className="follow-modal-body">
          {loading ? (
            <p className="muted follow-modal-empty">Loading...</p>
          ) : users.length === 0 ? (
            <p className="muted follow-modal-empty">
              {activeTab === "followers"
                ? `u/${username} doesn't have any followers yet.`
                : `u/${username} isn't following anyone yet.`}
            </p>
          ) : (
            <ul className="follow-list">
              {users.map((u) => (
                <li key={u._id} className="follow-row">
                  <Link
                    to={`/u/${encodeURIComponent(u.username)}`}
                    className="follow-user"
                    onClick={onClose}
                  >
                    <Avatar user={u} size={40} />
                    <div className="follow-user-text">
                      <strong>{u.displayName || u.username}</strong>
                      <span className="muted">u/{u.username}</span>
                      {u.bio && <p className="muted follow-user-bio">{u.bio}</p>}
                    </div>
                  </Link>

                  {!u.isSelf && (
                    <button
                      type="button"
                      className={`profile-pill ${u.isFollowing ? "" : "profile-pill-primary"}`}
                      onClick={() => toggleFollow(u)}
                      disabled={busyIds.has(u._id)}
                    >
                      {u.isFollowing ? "Following" : "Follow"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {hasMore && !loading && (
            <div className="follow-modal-more">
              <button
                type="button"
                className="profile-pill"
                onClick={loadMore}
                disabled={loadingMore}
              >
                {loadingMore ? "Loading..." : "Load more"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
