import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const EMAIL_RE = /^\S+@\S+\.\S+$/;

export default function Login() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { from, returnOnCancel } = location.state ?? {};
  const returnTo = from?.pathname
    ? { pathname: from.pathname, search: from.search, hash: from.hash }
    : '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (loading) return null;
  if (user) return <Navigate to={returnTo} replace />;

  const emailOk = EMAIL_RE.test(email.trim());
  const canSubmit = emailOk && password.length > 0 && !submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(returnTo, { replace: true });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <div className="signup-overlay">
      <div className="signup-card">
        <form onSubmit={handleSubmit} className="signup-step">
          <button
            type="button"
            className="icon-btn top-right"
            onClick={() => returnOnCancel ? navigate(returnTo, { replace: true }) : navigate('/')}
            aria-label="Close"
          >✕</button>

          <h1>Log In</h1>
          <p className="signup-sub">
            By continuing, you agree to our <a href="#">User Agreement</a> and acknowledge
            that you understand the <a href="#">Privacy Policy</a>.
          </p>

          {location.state?.message && <p className="success">{location.state.message}</p>}

          <div className="field">
            <label htmlFor="li-email">Email<span className="req">*</span></label>
            <input
              id="li-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoFocus
            />
            {emailOk && <span className="field-ok">✓</span>}
          </div>

          <div className="field">
            <label htmlFor="li-password">Password<span className="req">*</span></label>
            <input
              id="li-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? '🙈' : '👁'}
            </button>
          </div>

          {error && <p className="error">{error}</p>}

          <div className="signup-links">
            <Link to="/forgot-password">Forgot password?</Link>
            <span>New to Reddit? <Link to="/register">Sign Up</Link></span>
          </div>

          <button type="submit" className="signup-continue" disabled={!canSubmit}>
            {submitting ? 'Logging in...' : 'Log In'}
          </button>
        </form>
      </div>
    </div>
  );
}
