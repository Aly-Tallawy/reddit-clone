import { createContext, useContext, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // true until we know whether a saved token is still valid.
  // Without this, a refresh would flash "logged out" for a moment.
  const [loading, setLoading] = useState(true);

  // On app start: if a token was saved, ask the server who it belongs to.
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      return;
    }
    api('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => localStorage.removeItem('token')) // expired or invalid: discard
      .finally(() => setLoading(false));
  }, []);

  // Shared by login and register: both return { token, user }.
  const saveSession = ({ token, user }) => {
    localStorage.setItem('token', token);
    setUser(user);
  };

  const login = async (email, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { email, password } });
    saveSession(data);
    return data.user;
  };

  const register = async (signupToken, username, password) => {
    const data = await api('/auth/register', {
      method: 'POST',
      body: { signupToken, username, password },
    });
    saveSession(data);
    return data.user;
  };
  
  const logout = async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // Even if the server is unreachable, still log out locally.
    }
    localStorage.removeItem('token');
    setUser(null);
  };

  // Lets Profile push edits (bio/avatar) into the shared state.
  const updateUser = (updated) => setUser(updated);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser }}>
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