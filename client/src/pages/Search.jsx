import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import Avatar from '../components/Avatar';
import PostCard from '../components/PostCard';
import { useAuth } from '../context/AuthContext';

const VALID_TABS = ['all', 'posts', 'communities', 'people'];
const VALID_SORTS = ['relevance', 'new', 'top'];

const SORT_LABELS = {
  relevance: 'Relevance',
  new: 'New',
  top: 'Top',
};

export default function Search() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') || '').trim();
  const rawTab = params.get('tab');
  const rawSort = params.get('sort');
  const tab = VALID_TABS.includes(rawTab) ? rawTab : 'all';
  const sort = VALID_SORTS.includes(rawSort) ? rawSort : 'relevance';

  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Runs on first load and again every time q or sort changes.
  useEffect(() => {
    if (!q) {
      setResults(null);
      setLoading(false);
      setError('');
      return;
    }

    let cancelled = false; // ignore a late answer if the user searched again
    setLoading(true);
    setError('');

    api(`/search?q=${encodeURIComponent(q)}&sort=${encodeURIComponent(sort)}`)
      .then((data) => {
        if (!cancelled) setResults(data);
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
  }, [q, sort, user?._id]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };

  const handlePostDeleted = (postId) => {
    setResults((prev) =>
      prev ? { ...prev, posts: (prev.posts || []).filter((p) => p._id !== postId) } : prev
    );
  };

  const handleCommunityJoined = (communityId) => {
    setResults((prev) =>
      prev
        ? {
            ...prev,
            posts: (prev.posts || []).map((p) =>
              String(p.community?._id ?? p.community) === String(communityId)
                ? { ...p, joined: true }
                : p
            ),
          }
        : prev
    );
  };

  if (!q) return <p className="muted">Type something in the search box above.</p>;

  const posts = results?.posts || [];
  const communities = results?.communities || [];
  const users = results?.users || [];
  const totalCount = posts.length + communities.length + users.length;

  const tabs = [
    { id: 'all', label: 'All', count: totalCount },
    { id: 'posts', label: 'Posts', count: posts.length },
    { id: 'communities', label: 'Communities', count: communities.length },
    { id: 'people', label: 'People', count: users.length },
  ];

  const showPosts = tab === 'all' || tab === 'posts';
  const showCommunities = tab === 'all' || tab === 'communities';
  const showUsers = tab === 'all' || tab === 'people';

  return (
    <div className="search-page">
      <header className="search-header">
        <h1>Results for “{q}”</h1>

        <div className="search-controls">
          <div className="search-tabs" role="tablist" aria-label="Search categories">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`search-tab${tab === t.id ? ' active' : ''}`}
                onClick={() => updateParam('tab', t.id)}
              >
                {t.label}
                {results && <span className="search-tab-count">{t.count}</span>}
              </button>
            ))}
          </div>

          {showPosts && (
            <div className="search-sort" role="group" aria-label="Sort posts">
              <span className="search-sort-label">Sort:</span>
              {VALID_SORTS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`search-sort-btn${sort === s ? ' active' : ''}`}
                  onClick={() => updateParam('sort', s)}
                >
                  {SORT_LABELS[s]}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {loading && <p className="muted">Searching...</p>}
      {error && <p className="error">{error}</p>}

      {!loading && !error && results && (
        <>
          {showPosts && posts.length > 0 && (
            <section className="search-section">
              {tab === 'all' && <h2>Posts</h2>}
              <div className="post-ui search-post-list">
                {posts.map((post, i) => (
                  <div key={`${post._id}-${user?._id || 'guest'}`}>
                    {i > 0 && <hr className="feed-divider" />}
                    <PostCard
                      post={post}
                      showCommunity
                      onDeleted={handlePostDeleted}
                      onJoined={handleCommunityJoined}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {showCommunities && communities.length > 0 && (
            <section className="search-section">
              {tab === 'all' && <h2>Communities</h2>}
              {communities.map((c) => {
                const count = c.memberCount ?? 0;
                return (
                  <Link key={c._id} to={`/r/${c.name}`} className="result-card">
                    <span
                      className="search-community-badge"
                      style={c.themeColor ? { background: c.themeColor } : undefined}
                      aria-hidden="true"
                    >
                      r/
                    </span>
                    <div className="result-text">
                      <strong>r/{c.name}</strong>
                      <p className="muted result-bio">
                        {count} {count === 1 ? 'member' : 'members'}
                        {c.description && ` · ${c.description}`}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </section>
          )}

          {showUsers && users.length > 0 && (
            <section className="search-section">
              {tab === 'all' && <h2>People</h2>}
              {users.map((u) => (
                <Link key={u._id} to={`/u/${u.username}`} className="result-card">
                  <Avatar user={u} size={40} />
                  <div className="result-text">
                    <strong>u/{u.username}</strong>
                    {u.displayName && <span className="muted result-display">{u.displayName}</span>}
                    {u.bio && <p className="muted result-bio">{u.bio}</p>}
                  </div>
                </Link>
              ))}
            </section>
          )}

          {tab === 'all' && totalCount === 0 && <p>No results for “{q}”.</p>}
          {tab === 'posts' && posts.length === 0 && <p>No posts matched “{q}”.</p>}
          {tab === 'communities' && communities.length === 0 && (
            <p>No communities matched “{q}”.</p>
          )}
          {tab === 'people' && users.length === 0 && <p>No people matched “{q}”.</p>}
        </>
      )}
    </div>
  );
}
