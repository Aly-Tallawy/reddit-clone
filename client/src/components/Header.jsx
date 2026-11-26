import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Header() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <header className="header">
      <Link to="/" className="logo">reddit-clone</Link>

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