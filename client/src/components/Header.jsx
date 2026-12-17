import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import UserMenu from "./userMenu";

export default function Header() {
  const { user, loading } = useAuth();

  return (
    <header className="header">
      <Link to="/" className="logo">
        reddit-clone
      </Link>

      <nav className="nav">
        {/* While checking the saved token, show nothing (avoids a flicker) */}
        {loading ? null : user ? (
          <UserMenu />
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
