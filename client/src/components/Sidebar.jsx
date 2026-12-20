import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import Icon from './icons';
import GAMES from './games/gameList';
import GameLogo from './games/GameLogo';

// One row in the sidebar. "active" is worked out by the caller because some
// links share a path and differ only by their query string (Home vs Popular).
function SideLink({ to, icon, label, active }) {
  return (
    <Link
      to={to}
      className={'side-link' + (active ? ' side-link-active' : '')}
      aria-current={active ? 'page' : undefined}
    >
      <Icon name={icon} size={20} />
      <span>{label}</span>
    </Link>
  );
}

// A titled group that can be folded away, like "YOUR STUFF".
function SideSection({ title, children }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="side-section">
      <button
        type="button"
        className="side-section-head"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span>{title}</span>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={18} />
      </button>
      {open && <div className="side-section-body">{children}</div>}
    </section>
  );
}

export default function Sidebar() {
  const { user } = useAuth();
  const { unreadTotal } = useChat();
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const onHome = pathname === '/';
  const tab = params.get('tab');
  const feed = params.get('feed');
  const onMyProfile = user && pathname === `/u/${user.username}`;

  return (
    <aside className="sidebar" aria-label="Main navigation">
      <nav className="side-group">
        <SideLink to="/" icon="home" label="Home" active={onHome && feed !== 'following' && params.get('sort') !== 'top'} />
        <SideLink to="/?sort=top&t=week" icon="popular" label="Popular" active={onHome && feed !== 'following' && params.get('sort') === 'top'} />
        {user && (
          <SideLink to="/?feed=following" icon="community" label="Following" active={onHome && feed === 'following'} />
        )}
        <SideLink
          to={user ? '/communities/new' : '/login'}
          icon="plus"
          label="Start a community"
          active={pathname === '/communities/new'}
        />
      </nav>

      {user && (
        <>
          <hr className="side-divider" />
          <SideSection title="YOUR STUFF">
            <SideLink to={`/u/${user.username}`} icon="user" label="Profile" active={onMyProfile && !tab} />
            <SideLink
              to="/chat"
              icon="chat"
              label={unreadTotal > 0 ? `Chat (${unreadTotal > 99 ? '99+' : unreadTotal})` : 'Chat'}
              active={pathname === '/chat' || pathname.startsWith('/chat/')}
            />
            <SideLink to="/submit" icon="create" label="Create post" active={pathname === '/submit'} />
            <SideLink to={`/u/${user.username}?tab=saved`} icon="bookmark" label="Saved" active={onMyProfile && tab === 'saved'} />
            <SideLink to={`/u/${user.username}?tab=history`} icon="history" label="History" active={onMyProfile && tab === 'history'} />
          </SideSection>
        </>
      )}

      <hr className="side-divider" />
      <SideSection title="GAMES">
        {GAMES.map((g, i) => (
          <Link
            key={g.id}
            to={`/games/${g.id}`}
            className={'side-game' + (i === 0 ? ' side-game-featured' : '') + (pathname === `/games/${g.id}` ? ' side-link-active' : '')}
          >
            <GameLogo id={g.id} size={i === 0 ? 44 : 36} />
            <span className="side-game-text">
              <span className="side-game-name">{g.name}</span>
              {i === 0 && <span className="side-game-tagline">{g.tagline}</span>}
            </span>
          </Link>
        ))}
      </SideSection>

      <hr className="side-divider" />
      <p className="side-footer">reddit-clone · student project · 2026</p>
    </aside>
  );
}
