import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Icon from './icons';

const KEY = 'sidebar-collapsed';

const readCollapsed = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

// Frame for most pages: sidebar on the left, the current page on the right.
// The round button on the sidebar's edge folds it away and back.
export default function Layout() {
  const [collapsed, setCollapsed] = useState(readCollapsed);

  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(KEY, c ? '0' : '1');
      } catch {
        // not remembered, still applied for this visit
      }
      return !c;
    });
  };

  return (
    <div className={'layout' + (collapsed ? ' layout-collapsed' : '')}>
      <Sidebar />
      <button
        type="button"
        className="sidebar-toggle"
        onClick={toggle}
        aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
        aria-expanded={!collapsed}
      >
        <Icon name="menu" size={20} />
      </button>
      <main className="content">
        <Outlet />   {/* the matched page renders here */}
      </main>
    </div>
  );
}

// Frame for full-screen pages like login: no sidebar.
export function PlainLayout() {
  return (
    <main className="page-plain">
      <Outlet />
    </main>
  );
}
