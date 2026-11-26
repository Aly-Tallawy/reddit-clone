import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';

const EMAIL_RE = /^\S+@\S+\.\S+$/;

export default function EmailStep({ initialEmail, onSent, onClose }) {
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const cleaned = email.trim().toLowerCase();
  const valid = EMAIL_RE.test(cleaned);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setError('');
    setSending(true);
    try {
      const data = await api('/auth/signup/start', { method: 'POST', body: { email: cleaned } });
      onSent(cleaned, data.retryIn);
    } catch (err) {
      // a code was sent moments ago, so just carry on to the code screen
      if (err.status === 429 && err.data?.retryIn) onSent(cleaned, err.data.retryIn);
      else setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="signup-step">
      <button type="button" className="icon-btn top-right" onClick={onClose} aria-label="Close">✕</button>

      <h1>Sign Up</h1>
      <p className="signup-sub">
        By continuing, you agree to our <a href="#">User Agreement</a> and acknowledge
        that you understand the <a href="#">Privacy Policy</a>.
      </p>

      <div className={`field ${email && !valid ? 'field-bad' : ''}`}>
        <label htmlFor="su-email">Email<span className="req">*</span></label>
        <input
          id="su-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          autoFocus
        />
        {valid && <span className="field-ok">✓</span>}
      </div>

      {error && <p className="error">{error}</p>}

      <p className="signup-small">Already a redditor? <Link to="/login">Log In</Link></p>

      <button type="submit" className="signup-continue" disabled={!valid || sending}>
        {sending ? 'Sending...' : 'Continue'}
      </button>
    </form>
  );
}