import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';

export default function Search() {
  const [params] = useSearchParams();
  const q = (params.get('q') || '').trim();   // the text after ?q=

  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Runs on first load and again every time q changes.
  useEffect(() => {
    if (!q) { setResults(null); return; }

    let cancelled = false;        // ignore a late answer if the user searched again
    setLoading(true);
    setError('');

    api(`/search?q=${encodeURIComponent(q)}`)
      .then((data) => { if (!cancelled) setResults(data); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [q]);

  if (!q) return <p className="muted">Type something in the search box above.</p>;
  if (loading) return <p>Searching...</p>;
  if (error) return <p className="error">{error}</p>;
  if (!results) return null;

  const users = results.users || [];
  const communities = results.communities || [];

  return (
    <div className="search-page">
      <h1>Results for “{q}”</h1>

      {communities.length > 0 && (
        <section>
          <h2>Communities</h2>
          {communities.map((c) => (
            <Link key={c._id} to={`/r/${c.name}`} className="result-card">
              <div>
                <strong>r/{c.name}</strong>
                <p className="muted result-bio">
                  {c.memberCount ?? 0} {(c.memberCount ?? 0) === 1 ? 'member' : 'members'}
                  {c.description && ` · ${c.description}`}
                </p>
              </div>
            </Link>
          ))}
        </section>
      )}

      {users.length > 0 && (
        <section>
          <h2>Users</h2>
          {users.map((u) => (
            <Link key={u._id} to={`/u/${u.username}`} className="result-card">
              {u.avatarUrl ? (
                <img src={u.avatarUrl} alt="" className="avatar" width={40} height={40} />
              ) : (
                <div className="avatar avatar-fallback">{u.username[0].toUpperCase()}</div>
              )}
              <div>
                <strong>u/{u.username}</strong>
                {u.bio && <p className="muted result-bio">{u.bio}</p>}
              </div>
            </Link>
          ))}
        </section>
      )}

      {users.length === 0 && communities.length === 0 && (
        <p>No results for “{q}”.</p>
      )}
    </div>
  );
}
