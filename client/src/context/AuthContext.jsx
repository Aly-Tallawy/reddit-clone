import { createContext, useContext, useState, useSyncExternalStore } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api } from '../api';
import { createAuthSession } from './authSession';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session] = useState(() => createAuthSession(window, api));
  const { user, loading } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const { login, register, logout, updateUser } = session;

  // Discard private component state (including chat and history) on identity changes.
  return (
    <AuthContext.Provider key={user?._id ?? 'guest'}
      value={{ user, loading, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

// Hook every component uses: const { user, logout } = useAuth();
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

// Wrap any page that requires login, e.g. Member 3's CreatePost:
// <Route path="/submit" element={<RequireAuth><CreatePost /></RequireAuth>} />
export function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <p>Loading...</p>;
  if (!user) {
    // Remember where they wanted to go, so Login can send them back.
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return children;
}
