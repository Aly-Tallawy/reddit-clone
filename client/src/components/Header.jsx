import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import useTheme from "../utils/useTheme";
import Icon from "./icons";
import UserMenu from "./userMenu";

export default function Header() {
  const { user, loading } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [term, setTerm] = useState(""); // what's typed in the search box

  const handleSearch = (e) => {
    e.preventDefault();               // stop the browser's full page reload
    const q = term.trim();
    if (!q) return;                   // ignore an empty search
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  const dark = theme === "dark";

  return (
    <header className="header">
      <Link to="/" className="logo" aria-label="reddit-clone home">
        <span className="logo-mark" aria-hidden="true">r</span>
        <span className="logo-text">reddit-clone</span>
      </Link>

      <form className="search-form" onSubmit={handleSearch} role="search">
        <Icon name="search" size={18} className="search-icon" />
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
        <button
          type="button"
          className="header-icon-btn"
          onClick={toggle}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          title={dark ? "Light mode" : "Dark mode"}
        >
          <Icon name={dark ? "sun" : "moon"} size={20} />
        </button>

        {/* While checking the saved token, show nothing (avoids a flicker) */}
        {loading ? null : user ? (
          <>
            <Link to="/submit" className="header-create">
              <Icon name="create" size={20} />
              <span>Create</span>
            </Link>
            <UserMenu />
          </>
        ) : (
          <>
            <Link to="/login" className="btn-login">Log In</Link>
            <Link to="/register" className="btn-signup">Sign Up</Link>
          </>
        )}
      </nav>
    </header>
  );
}
