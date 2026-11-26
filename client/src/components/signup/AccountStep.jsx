import { useEffect, useState } from 'react';
import { api } from '../../api';
import { useAuth } from '../../context/AuthContext';

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

export default function AccountStep({ signupToken, onBack, onCreated }) {
  const { register } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [check, setCheck] = useState({ state: 'idle', message: '' });
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);

  const suggest = async () => {
    try {
      const data = await api('/auth/username-suggestion');
      setUsername(data.username);
    } catch {
      // not fatal, they can type their own
    }
  };

  useEffect(() => {
    suggest();
  }, []);

  useEffect(() => {
    if (!username) {
      setCheck({ state: 'idle', message: '' });
      return;
    }
    if (!USERNAME_RE.test(username)) {
      setCheck({ state: 'bad', message: '3-20 characters: letters, numbers and _' });
      return;
    }

    setCheck({ state: 'checking', message: 'Checking...' });
    let cancelled = false;

    const id = setTimeout(async () => {
      try {
        const data = await api(`/auth/username-available?username=${encodeURIComponent(username)}`);
        if (!cancelled) setCheck({ state: data.available ? 'ok' : 'bad', message: data.message });
      } catch {
        if (!cancelled) setCheck({ state: 'idle', message: '' });
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [username]);

  const passwordOk = password.length >= 6;
  const canSubmit = check.state === 'ok' && passwordOk && !busy;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(signupToken, username, password);
      onCreated();
    } catch (err) {
      if (err.status === 401) setExpired(true);
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="signup-step">
      <button type="button" className="icon-btn top-left" onClick={onBack} aria-label="Back">←</button>

      <h1>Create your username and password</h1>
      <p className="signup-sub">
        Reddit is anonymous, so your username is what you'll go by here. Choose wisely,
        because once you get a name, you can't change it.
      </p>

      <div className={`field ${check.state === 'bad' ? 'field-bad' : ''}`}>
        <label htmlFor="su-username">Username<span className="req">*</span></label>
        <input
          id="su-username"
          value={username}
          onChange={(e) => setUsername(e.target.value.trim())}
          maxLength={20}
          autoComplete="username"
        />
        {check.state === 'ok' && <span className="field-ok">✓</span>}
        <button type="button" className="icon-btn" onClick={suggest} aria-label="Suggest another username">⟳</button>
      </div>
      {check.message && (
        <p className={check.state === 'ok' ? 'success' : check.state === 'bad' ? 'error' : 'muted'}>
          {check.message}
        </p>
      )}

      <div className="field">
        <label htmlFor="su-password">Password<span className="req">*</span></label>
        <input
          id="su-password"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
        />
        {passwordOk && <span className="field-ok">✓</span>}
        <button
          type="button"
          className="icon-btn"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
        >
          {showPassword ? '🙈' : '👁'}
        </button>
      </div>

      {error && (
        <p className="error">
          {error}{' '}
          {expired && <button type="button" className="link-btn" onClick={onBack}>Start again</button>}
        </p>
      )}

      <button type="submit" className="signup-continue" disabled={!canSubmit}>
        {busy ? 'Creating...' : 'Continue'}
      </button>
    </form>
  );
}