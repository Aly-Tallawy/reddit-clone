import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';

// Frame for most pages: sidebar on the left, the current page on the right.
export default function Layout() {
  return (
    <div className="layout">
      <Sidebar />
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