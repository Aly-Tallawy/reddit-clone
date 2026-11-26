import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // One handler for all inputs: uses each input's "name" attribute.
  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();               // stop the browser reloading the page
    setError('');
    setSubmitting(true);
    try {
      await login(form.email, form.password);
      // Go back to the page RequireAuth bounced them from, or home.
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setError(err.message);          // e.g. "Invalid email or password"
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <h1>Log in</h1>
      <form onSubmit={handleSubmit} className="auth-form">
        <label>
          Email
          <input type="email" name="email" value={form.email}
                 onChange={handleChange} required autoComplete="email" />
        </label>
        <label>
          Password
          <input type="password" name="password" value={form.password}
                 onChange={handleChange} required autoComplete="current-password" />
        </label>

        {location.state?.message && <p className="success">{location.state.message}</p>}
        {error && <p className="error">{error}</p>}

        <button type="submit" disabled={submitting}>
          {submitting ? 'Logging in...' : 'Log in'}
        </button>
      </form>
      <p><Link to="/forgot-password">Forgot password?</Link></p>
      <p>New to Reddit? <Link to="/register">Create an account</Link></p>
    </div>
  );
}