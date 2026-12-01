import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Sidebar() {
  const { user } = useAuth();

  const linkClass = ({ isActive }) =>
    'side-link' + (isActive ? ' side-link-active' : '');

  return (
    <aside className="sidebar">
      <nav>
        <NavLink to="/" end className={linkClass}>
          <span className="side-icon" aria-hidden="true">🏠</span> Home
        </NavLink>

        {user && (
          <>
            <NavLink to={`/u/${user.username}`} className={linkClass}>
              <span className="side-icon" aria-hidden="true">👤</span> My profile
            </NavLink>
            <NavLink to="/submit" className={linkClass}>
              <span className="side-icon" aria-hidden="true">➕</span> Create post
            </NavLink>
            <NavLink to="/communities/new" className={linkClass}>
              <span className="side-icon" aria-hidden="true">🏘️</span> Create community
            </NavLink>
          </>
        )}
      </nav>

      {/* Later: list of joined communities (needs Member 2's "my communities" endpoint). */}
    </aside>
  );
}