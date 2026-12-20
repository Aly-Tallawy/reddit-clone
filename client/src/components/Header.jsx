import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { useChat } from "../context/ChatContext";
import useTheme from "../utils/useTheme";
import Avatar from "./Avatar";
import Icon from "./icons";
import UserMenu from "./userMenu";

export default function Header() {
  const { user, loading } = useAuth();
  const { unreadTotal, toggleDrawer, drawerOpen, drawerMinimized } = useChat();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const searchRef = useRef(null);

  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestions, setSuggestions] = useState(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  const trimmed = term.trim();

  // Keep the search box in sync when navigating directly to /search?q=...
  useEffect(() => {
    if (location.pathname === "/search") {
      const q = new URLSearchParams(location.search).get("q") || "";
      setTerm(q);
    }
    setOpen(false);
    setActiveIndex(-1);
  }, [location.pathname, location.search]);

  // Close autocomplete when clicking outside the search box
  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e) => {
      if (!searchRef.current?.contains(e.target)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [open]);

  // Debounced live autocomplete for communities & users
  useEffect(() => {
    if (!open || !trimmed) {
      setSuggesting(false);
      if (!trimmed) setSuggestions(null);
      return;
    }

    let cancelled = false;
    setSuggesting(true);
    setActiveIndex(-1);

    const timer = setTimeout(() => {
      api(`/search/suggest?q=${encodeURIComponent(trimmed)}`)
        .then((data) => {
          if (!cancelled) setSuggestions({ query: trimmed, ...data });
        })
        .catch(() => {
          if (!cancelled) setSuggestions({ query: trimmed, communities: [], users: [] });
        })
        .finally(() => {
          if (!cancelled) setSuggesting(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed, open]);

  const freshSuggestions = suggestions?.query === trimmed ? suggestions : null;
  const communities = freshSuggestions?.communities || [];
  const users = freshSuggestions?.users || [];

  // Flat list of selectable items for ArrowUp / ArrowDown / Enter navigation
  const items = trimmed
    ? [
        ...communities.map((c) => ({
          key: `c-${c._id}`,
          to: `/r/${c.name}`,
        })),
        ...users.map((u) => ({
          key: `u-${u._id}`,
          to: `/u/${u.username}`,
        })),
        {
          key: "search-all",
          to: `/search?q=${encodeURIComponent(trimmed)}`,
        },
      ]
    : [];

  const goTo = (path) => {
    setOpen(false);
    setActiveIndex(-1);
    navigate(path);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (!trimmed) return;
    if (open && activeIndex >= 0 && items[activeIndex]) {
      goTo(items[activeIndex].to);
      return;
    }
    goTo(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (!open || items.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? items.length - 1 : i - 1));
    }
  };

  const dark = theme === "dark";
  const showDropdown = open && Boolean(trimmed);
  let itemCursor = 0;

  return (
    <header className="header">
      <Link to="/" className="logo" aria-label="reddit-clone home">
        <span className="logo-mark" aria-hidden="true">r</span>
        <span className="logo-text">reddit-clone</span>
      </Link>

      <form
        ref={searchRef}
        className="search-form"
        onSubmit={handleSearch}
        role="search"
      >
        <Icon name="search" size={18} className="search-icon" />
        <input
          type="search"
          className="search-input"
          placeholder="Search reddit-clone"
          aria-label="Search"
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          autoComplete="off"
          value={term}
          maxLength={50}              /* same limit as the server's validate.js */
          onFocus={() => {
            if (term.trim()) setOpen(true);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setTerm(next);
            setOpen(Boolean(next.trim()));
          }}
          onKeyDown={handleKeyDown}
        />

        {showDropdown && (
          <div className="search-dropdown" role="listbox" aria-label="Search suggestions">
            {suggesting && !freshSuggestions && (
              <p className="search-dropdown-status">Searching...</p>
            )}

            {communities.length > 0 && (
              <div className="search-dropdown-group">
                <div className="search-dropdown-heading">Communities</div>
                {communities.map((c) => {
                  const idx = itemCursor++;
                  const count = c.memberCount ?? 0;
                  return (
                    <Link
                      key={c._id}
                      to={`/r/${c.name}`}
                      role="option"
                      aria-selected={activeIndex === idx}
                      className={`search-dropdown-item${activeIndex === idx ? " active" : ""}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        setOpen(false);
                        setActiveIndex(-1);
                      }}
                    >
                      <span
                        className="search-community-badge search-community-badge-sm"
                        style={c.themeColor ? { background: c.themeColor } : undefined}
                        aria-hidden="true"
                      >
                        r/
                      </span>
                      <span className="search-dropdown-text">
                        <strong>r/{c.name}</strong>
                        <small>
                          {count} {count === 1 ? "member" : "members"}
                        </small>
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}

            {users.length > 0 && (
              <div className="search-dropdown-group">
                <div className="search-dropdown-heading">People</div>
                {users.map((u) => {
                  const idx = itemCursor++;
                  return (
                    <Link
                      key={u._id}
                      to={`/u/${u.username}`}
                      role="option"
                      aria-selected={activeIndex === idx}
                      className={`search-dropdown-item${activeIndex === idx ? " active" : ""}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        setOpen(false);
                        setActiveIndex(-1);
                      }}
                    >
                      <Avatar user={u} size={28} />
                      <span className="search-dropdown-text">
                        <strong>u/{u.username}</strong>
                        {u.displayName && <small>{u.displayName}</small>}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}

            {(() => {
              const idx = itemCursor++;
              return (
                <Link
                  to={`/search?q=${encodeURIComponent(trimmed)}`}
                  role="option"
                  aria-selected={activeIndex === idx}
                  className={`search-dropdown-item search-dropdown-footer${activeIndex === idx ? " active" : ""}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    setOpen(false);
                    setActiveIndex(-1);
                  }}
                >
                  <Icon name="search" size={16} />
                  <span>
                    Search for <strong>“{trimmed}”</strong>
                  </span>
                </Link>
              );
            })()}
          </div>
        )}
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
            <button
              type="button"
              className="header-icon-btn header-chat-btn"
              onClick={() => {
                if (
                  location.pathname === "/chat" ||
                  location.pathname.startsWith("/chat/")
                ) {
                  return;
                }
                toggleDrawer();
              }}
              aria-label={unreadTotal > 0 ? `Chat (${unreadTotal} unread)` : "Chat"}
              aria-expanded={drawerOpen && !drawerMinimized}
              title="Open chat"
            >
              <Icon name="chat" size={20} />
              {unreadTotal > 0 && (
                <span className="chat-badge">
                  {unreadTotal > 99 ? "99+" : unreadTotal}
                </span>
              )}
            </button>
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
