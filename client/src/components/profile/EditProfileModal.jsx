import { useEffect, useState } from "react";
import { api } from "../../api";
import Avatar from "../Avatar";

const LIMITS = { displayName: 30, bio: 300 };

export default function EditProfileModal({ profile, onClose, onSaved }) {
  const [form, setForm] = useState({
    displayName: profile.displayName || "",
    bio: profile.bio || "",
    avatarUrl: profile.avatarUrl || "",
    bannerUrl: profile.bannerUrl || "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const data = await api("/users/me", { method: "PATCH", body: form });
      onSaved(data.user);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        className="modal-card"
        onSubmit={handleSubmit}
        aria-label="Edit profile"
      >
        <div className="modal-head">
          <h2>Edit profile</h2>
          <button
            type="button"
            className="profile-icon-btn"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="modal-preview">
          <Avatar
            user={{ username: profile.username, avatarUrl: form.avatarUrl }}
            size={64}
          />
          <div>
            <strong>{form.displayName || profile.username}</strong>
            <div className="muted">u/{profile.username}</div>
          </div>
        </div>

        <label className="modal-field">
          Display name ({form.displayName.length}/{LIMITS.displayName})
          <input
            value={form.displayName}
            maxLength={LIMITS.displayName}
            onChange={set("displayName")}
          />
        </label>
        <label className="modal-field">
          About ({form.bio.length}/{LIMITS.bio})
          <textarea
            value={form.bio}
            maxLength={LIMITS.bio}
            rows={3}
            onChange={set("bio")}
          />
        </label>
        <label className="modal-field">
          Avatar image URL
          <input
            type="url"
            value={form.avatarUrl}
            placeholder="https://..."
            onChange={set("avatarUrl")}
          />
        </label>
        <label className="modal-field">
          Banner image URL
          <input
            type="url"
            value={form.bannerUrl}
            placeholder="https://..."
            onChange={set("bannerUrl")}
          />
        </label>

        {error && <p className="error">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="profile-pill" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="profile-pill profile-pill-primary"
            disabled={saving}
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
