import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';

const EMAIL_RE = /^\S+@\S+\.\S+$/;

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const emailOk = EMAIL_RE.test(email.trim());

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      const data = await api('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } });
      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="signup-overlay">
      <div className="signup-card">
        <form onSubmit={handleSubmit} className="signup-step">
          <button type="button" className="icon-btn top-left" onClick={() => navigate('/login')} aria-label="Back">←</button>

          <h1>Reset your password</h1>
          <p className="signup-sub">
            Enter your email address and we'll send you a link to reset your password.
          </p>

          <div className="field">
            <label htmlFor="fp-email">Email<span className="req">*</span></label>
            <input
              id="fp-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoFocus
            />
            {emailOk && <span className="field-ok">✓</span>}
          </div>

          {message && <p className="success">{message}</p>}
          {error && <p className="error">{error}</p>}

          <button type="submit" className="signup-continue" disabled={!emailOk || submitting}>
            {submitting ? 'Sending...' : 'Reset password'}
          </button>
        </form>
      </div>
    </div>
  );
}