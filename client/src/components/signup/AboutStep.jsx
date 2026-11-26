import { useState } from 'react';
import { api } from '../../api';
import { useAuth } from '../../context/AuthContext';

const OPTIONS = [
  { value: 'woman', label: 'Woman' },
  { value: 'man', label: 'Man' },
  { value: 'non-binary', label: 'Non-binary' },
  { value: 'prefer-not-to-say', label: 'I prefer not to say' },
];

export default function AboutStep({ onDone }) {
  const { updateUser } = useAuth();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const choose = async (gender) => {
    setError('');
    setSaving(true);
    try {
      const data = await api('/users/me', { method: 'PATCH', body: { gender } });
      updateUser(data.user);
      onDone();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="signup-step">
      <button type="button" className="link-btn top-right" onClick={onDone}>Skip</button>

      <h1>About you</h1>
      <p className="signup-sub">
        Reddit has tons of communities specifically for women, men, and non-binary people.
      </p>

      <p className="signup-question">How do you identify?</p>
      <div className="option-list">
        {OPTIONS.map((o) => (
          <button key={o.value} type="button" className="option-btn" onClick={() => choose(o.value)} disabled={saving}>
            {o.label}
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
    </div>
  );
}