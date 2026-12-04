import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import PostCard from "./PostCard";
import "../styles/posts.css";

const PAGE_SIZE = 10;

export default function PostFeed({ community, canModerate = false }) {
  const { user } = useAuth();
  const [sort, setSort] = useState("new");
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPage = async (pageToLoad) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      sort,
      page: pageToLoad,
      limit: PAGE_SIZE,
    });
    if (community) params.set("community", community);

    try {
      const data = await api(`/posts?${params}`);
      setPosts((old) =>
        pageToLoad === 1 ? data.posts : [...old, ...data.posts],
      );
      setPage(pageToLoad);
      setHasMore(data.hasMore);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPage(1);
  }, [sort, community]);

  const removePost = (id) => setPosts((old) => old.filter((p) => p._id !== id));

  const markJoined = (communityId) =>
    setPosts((old) =>
      old.map((p) =>
        p.community?._id === communityId ? { ...p, joined: true } : p,
      ),
    );

  return (
    <section className="post-ui feed">
      <div className="feed-toolbar">
        {["new", "top"].map((s) => (
          <button
            key={s}
            className={`feed-tab${sort === s ? " active" : ""}`}
            onClick={() => setSort(s)}
          >
            {s === "new" ? "New" : "Top"}
          </button>
        ))}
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
            onDeleted={removePost}
            onJoined={markJoined}
          />
        </div>
      ))}

      {error && <p className="post-error feed-message">{error}</p>}
      {loading && <p className="feed-message">Loading...</p>}
      {!loading && !error && posts.length === 0 && (
        <p className="feed-message">No posts yet.</p>
      )}

      {hasMore && !loading && (
        <div className="feed-more">
          <button
            className="post-btn post-btn-secondary"
            onClick={() => loadPage(page + 1)}
          >
            Load more
          </button>
        </div>
      )}
    </section>
  );
}
