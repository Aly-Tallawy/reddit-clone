import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Header() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [term, setTerm] = useState('');

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const q = term.trim();
    if (!q) return;
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <header className="header">
      <Link to="/" className="logo">
        <span className="logo-text">reddit-clone</span>
      </Link>

      <form className="search-form" onSubmit={handleSearch} role="search">
        <input
          type="search"
          className="search-input"
          placeholder="Search reddit-clone"
          aria-label="Search"
          value={term}
          maxLength={50}
          onChange={(e) => setTerm(e.target.value)}
        />
      </form>

      <nav className="nav">
        {/* While checking the saved token, show nothing (avoids a flicker) */}
        {loading ? null : user ? (
          <>
            <Link to={`/u/${user.username}`} className="nav-user">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="avatar avatar-sm"
                     width={28} height={28} />
              ) : (
                <span className="avatar avatar-fallback avatar-sm">
                  {user.username[0].toUpperCase()}
                </span>
              )}
              <span>u/{user.username}</span>
            </Link>
            <button className="btn-ghost" onClick={handleLogout}>Log out</button>
          </>
        ) : (
          <>
            <Link to="/login" className="btn-login">Log in</Link>
            <Link to="/register" className="btn-signup">Sign up</Link>
          </>
        )}
      </nav>
    </header>
  );
}