import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';

export default function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const longEnough = password.length >= 6;
  const matches = longEnough && password === confirm;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await api(`/auth/reset-password/${token}`, { method: 'POST', body: { password } });
      navigate('/login', { replace: true, state: { message: data.message } });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <div className="signup-overlay">
      <div className="signup-card">
        <form onSubmit={handleSubmit} className="signup-step">
          <button type="button" className="icon-btn top-left" onClick={() => navigate('/login')} aria-label="Back">←</button>

          <h1>Set a new password</h1>
          <p className="signup-sub">Choose a password with at least 6 characters.</p>

          <div className="field">
            <label htmlFor="rp-password">New password<span className="req">*</span></label>
            <input
              id="rp-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              autoFocus
            />
            {longEnough && <span className="field-ok">✓</span>}
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? '🙈' : '👁'}
            </button>
          </div>

          <div className={`field ${confirm && !matches ? 'field-bad' : ''}`}>
            <label htmlFor="rp-confirm">Confirm password<span className="req">*</span></label>
            <input
              id="rp-confirm"
              type={showPassword ? 'text' : 'password'}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
            />
            {matches && <span className="field-ok">✓</span>}
          </div>

          {error && (
            <p className="error">
              {error}{' '}
              {error.includes('expired') && <Link to="/forgot-password">Request a new link</Link>}
            </p>
          )}

          <button type="submit" className="signup-continue" disabled={!matches || submitting}>
            {submitting ? 'Saving...' : 'Reset password'}
          </button>
        </form>
      </div>
    </div>
  );
}