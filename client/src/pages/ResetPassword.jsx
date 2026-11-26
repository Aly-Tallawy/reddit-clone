import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';

export default function ResetPassword() {
  const { token } = useParams();            // from /reset-password/:token
  const navigate = useNavigate();

  const [form, setForm] = useState({ password: '', confirm: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 6) return setError('Password must be at least 6 characters');
    if (form.password !== form.confirm) return setError('Passwords do not match');

    setSubmitting(true);
    try {
      const data = await api(`/auth/reset-password/${token}`, {
        method: 'POST',
        body: { password: form.password },
      });
      // Send them to Login with a success banner.
      navigate('/login', { replace: true, state: { message: data.message } });
    } catch (err) {
      setError(err.message);   // e.g. "Reset link is invalid or has expired"
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <h1>Set a new password</h1>
      <form onSubmit={handleSubmit} className="auth-form">
        <label>
          New password
          <input type="password" name="password" value={form.password}
                 onChange={handleChange} required autoComplete="new-password" />
        </label>
        <label>
          Confirm new password
          <input type="password" name="confirm" value={form.confirm}
                 onChange={handleChange} required autoComplete="new-password" />
        </label>

        {error && (
          <p className="error">
            {error}{' '}
            {error.includes('expired') && <Link to="/forgot-password">Request a new link</Link>}
          </p>
        )}

        <button type="submit" disabled={submitting}>
          {submitting ? 'Saving...' : 'Reset password'}
        </button>
      </form>
    </div>
  );
}