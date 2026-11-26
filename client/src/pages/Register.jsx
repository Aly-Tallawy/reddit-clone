import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Quick client-side checks: instant feedback, no server round trip.
    // The server still validates everything; never trust the client.
    if (form.password.length < 6) return setError('Password must be at least 6 characters');
    if (form.password !== form.confirm) return setError('Passwords do not match');

    setSubmitting(true);
    try {
      await register(form.username, form.email, form.password);
      navigate('/', { replace: true });   // already logged in after registering
    } catch (err) {
      setError(err.message);              // e.g. "username is already taken"
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <h1>Create account</h1>
      <form onSubmit={handleSubmit} className="auth-form">
        <label>
          Username
          <input name="username" value={form.username} onChange={handleChange}
                 required minLength={3} maxLength={20}
                 pattern="[a-zA-Z0-9_]+" title="Letters, numbers and underscores only" />
        </label>
        <label>
          Email
          <input type="email" name="email" value={form.email}
                 onChange={handleChange} required autoComplete="email" />
        </label>
        <label>
          Password
          <input type="password" name="password" value={form.password}
                 onChange={handleChange} required autoComplete="new-password" />
        </label>
        <label>
          Confirm password
          <input type="password" name="confirm" value={form.confirm}
                 onChange={handleChange} required autoComplete="new-password" />
        </label>

        {error && <p className="error">{error}</p>}

        <button type="submit" disabled={submitting}>
          {submitting ? 'Creating...' : 'Sign up'}
        </button>
      </form>
      <p>Already have an account? <Link to="/login">Log in</Link></p>
    </div>
  );
}