import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { timeAgo } from "./PostCard";

const LIMIT = 5;

// Right-rail card: the posts this user opened most recently.
// Reads the same history list the profile's History tab uses.
export default function RecentPosts() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    api(`/users/me/lists/history?limit=${LIMIT}`)
      .then((data) => !cancelled && setItems(data.items || []))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [user]);

  const clear = async () => {
    try {
      await api("/users/me/history", { method: "DELETE" });
      setItems([]);
    } catch (err) {
      setError(err.message);
    }
  };

  if (!user || (!items.length && !error)) return null;

  return (
    <section className="rail-card recent-posts" aria-labelledby="recent-title">
      <div className="rail-card-head">
        <h2 id="recent-title">Recent posts</h2>
        <button type="button" className="rail-link-btn" onClick={clear}>
          Clear
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      <ul>
        {items.map((p) => (
          <li key={p._id}>
            <div className="recent-meta">
              {p.community?.name && <span className="recent-community">r/{p.community.name}</span>}
              <span> · {timeAgo(p.createdAt, true)}</span>
            </div>
            <Link to={`/post/${p._id}`} className="recent-title">
              {p.title}
            </Link>
            <div className="recent-stats">
              {p.score ?? 0} upvotes · {p.commentCount ?? 0} comments
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
