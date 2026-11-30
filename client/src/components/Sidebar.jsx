import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Sidebar() {
  const { user } = useAuth();

  // NavLink tells us whether its link matches the current URL.
  const linkClass = ({ isActive }) =>
    'side-link' + (isActive ? ' side-link-active' : '');

  return (
    <aside className="sidebar">
      <nav>
        <NavLink to="/" end className={linkClass}>
          <span className="side-icon" aria-hidden="true">🏠</span> Home
        </NavLink>

        {user && (
          <NavLink to={`/u/${user.username}`} className={linkClass}>
            <span className="side-icon" aria-hidden="true">👤</span> My profile
          </NavLink>
        )}

        {user && (
           <NavLink to="/submit" className={linkClass}>
            <span className="side-icon" aria-hidden="true">➕</span> Create post
         </NavLink>
        )}
      </nav>

      {/* Member 2 will add here: "Create community" and the list of joined communities. */}
    </aside>
  );
}