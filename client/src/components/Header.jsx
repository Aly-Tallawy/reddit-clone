import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Header() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [term, setTerm] = useState(''); // what's typed in the search box

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const handleSearch = (e) => {
    e.preventDefault();               // stop the browser's full page reload
    const q = term.trim();
    if (!q) return;                   // ignore an empty search
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <header className="header">
      <Link to="/" className="logo">reddit-clone</Link>

      <form className="search-form" onSubmit={handleSearch} role="search">
        <input
          type="search"
          className="search-input"
          placeholder="Search reddit-clone"
          aria-label="Search"
          value={term}
          maxLength={50}              /* same limit as the server's validate.js */
          onChange={(e) => setTerm(e.target.value)}
        />
      </form>

      <nav className="nav">
        {/* While checking the saved token, show nothing (avoids a flicker) */}
        {loading ? null : user ? (
          <>
            <Link to={`/u/${user.username}`}>u/{user.username}</Link>
            <button onClick={handleLogout}>Log out</button>
          </>
        ) : (
          <>
            <Link to="/login">Log in</Link>
            <Link to="/register">Sign up</Link>
          </>
        )}
      </nav>
    </header>
  );
}