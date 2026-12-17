import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import UserMenu from "./userMenu";

export default function Header() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [term, setTerm] = useState(""); // what's typed in the search box

  const handleSearch = (e) => {
    e.preventDefault();               // stop the browser's full page reload
    const q = term.trim();
    if (!q) return;                   // ignore an empty search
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
          maxLength={50}              /* same limit as the server's validate.js */
          onChange={(e) => setTerm(e.target.value)}
        />
      </form>

      <nav className="nav">
        {/* While checking the saved token, show nothing (avoids a flicker) */}
        {loading ? null : user ? (
          <UserMenu />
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
