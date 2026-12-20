import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import useTheme from "../utils/useTheme";
import Avatar from "./Avatar";
import Icon from "./icons";

export default function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { theme, toggle: toggleTheme } = useTheme();
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e) => {
      if (!boxRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleLogout = async () => {
    setOpen(false);
    await logout();
    navigate("/");
  };

  const close = () => setOpen(false);

  return (
    <div className="user-menu" ref={boxRef}>
      <button
        type="button"
        className="user-menu-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open profile menu"
      >
        <Avatar user={user} size={32} />
        <span className="online-dot" />
      </button>

      {open && (
        <div className="user-menu-panel" role="menu">
          <Link
            to={`/u/${user.username}`}
            className="user-menu-item user-menu-profile"
            onClick={close}
            role="menuitem"
          >
            <Avatar user={user} size={36} />
            <span>
              <strong>View Profile</strong>
              <small>u/{user.username}</small>
            </span>
          </Link>
          <Link
            to={`/u/${user.username}?edit=1`}
            className="user-menu-item"
            onClick={close}
            role="menuitem"
          >
            <span className="user-menu-icon"><Icon name="user" /></span> Edit Avatar
          </Link>
          <button
            type="button"
            className="user-menu-item"
            onClick={toggleTheme}
            role="menuitemcheckbox"
            aria-checked={theme === "dark"}
          >
            <span className="user-menu-icon"><Icon name="moon" /></span> Dark Mode
            <span
              className={`switch ${theme === "dark" ? "switch-on" : ""}`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            className="user-menu-item"
            onClick={handleLogout}
            role="menuitem"
          >
            <span className="user-menu-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l4-4-4-4M14 12H4" /></svg>
            </span> Log Out
          </button>
        </div>
      )}
    </div>
  );
}
