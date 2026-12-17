import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';

export default function Profile() {
  const { username } = useParams();          // from the URL /u/:username
  const { user, updateUser } = useAuth();

  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ bio: '', avatarUrl: '' });
  const [saving, setSaving] = useState(false);

  const isOwner = user?.username === username;

  // Load the profile whenever the username in the URL changes.
  useEffect(() => {
    let cancelled = false;   // ignore late responses after navigating away
    setProfile(null);
    setError('');
    setEditing(false);

    api(`/users/${encodeURIComponent(username)}`)
      .then((data) => { if (!cancelled) setProfile(data.user); })
      .catch((err) => { if (!cancelled) setError(err.message); });

    return () => { cancelled = true; };
  }, [username]);

  const startEditing = () => {
    setForm({ bio: profile.bio || '', avatarUrl: profile.avatarUrl || '' });
    setEditing(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const data = await api('/users/me', { method: 'PATCH', body: form });
      setProfile((p) => ({ ...p, bio: data.user.bio, avatarUrl: data.user.avatarUrl }));
      updateUser(data.user);   // keep the header etc. in sync
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (error && !profile) return <p className="error">{error}</p>;
  if (!profile) return <p>Loading...</p>;

  return (
    <div className="profile-page">
      {profile.avatarUrl && (
        <img src={profile.avatarUrl} alt={`${profile.username}'s avatar`}
             className="avatar" width={80} height={80} />
      )}
      <h1>u/{profile.username}</h1>
      <p className="muted">
        {profile.karma ?? 0} karma · Joined {new Date(profile.createdAt).toLocaleDateString()}
      </p>

      {!editing ? (
        <>
          <p>{profile.bio || 'No bio yet.'}</p>
          {isOwner && <button onClick={startEditing}>Edit profile</button>}
        </>
      ) : (
        <form onSubmit={handleSave} className="auth-form">
          <label>
            Bio ({form.bio.length}/300)
            <textarea value={form.bio} maxLength={300} rows={4}
                      onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          </label>
          <label>
            Avatar URL
            <input type="url" value={form.avatarUrl}
                   onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })} />
          </label>

          {error && <p className="error">{error}</p>}

          <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
          <button type="button" onClick={() => setEditing(false)}>Cancel</button>
        </form>
      )}
    </div>
  );
}