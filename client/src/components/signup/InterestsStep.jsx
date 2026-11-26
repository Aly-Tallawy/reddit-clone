import { useEffect, useState } from "react";
import { api } from "../../api";
import { useAuth } from "../../context/AuthContext";

const MIN = 5;

export default function InterestsStep({ onDone }) {
  const { updateUser } = useAuth();
  const [all, setAll] = useState([]);
  const [selected, setSelected] = useState(() => new Set());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api("/auth/interests")
      .then((data) => setAll(data.interests))
      .catch((err) => setError(err.message));
  }, []);

  const toggle = (name) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });

  const finish = async () => {
    setError("");
    setSaving(true);
    try {
      const data = await api("/users/me", {
        method: "PATCH",
        body: { interests: [...selected], onboarded: true },
      });
      updateUser(data.user);
      onDone();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="signup-step">
      <h1>Tell us about your interests</h1>
      <div className="interests-head">
        <span className="signup-sub">Select at least {MIN} interests</span>
        <span className="muted">{selected.size}</span>
      </div>

      <div className="chip-list">
        {all.map((name) => (
          <button
            key={name}
            type="button"
            className={`chip ${selected.has(name) ? "chip-on" : ""}`}
            aria-pressed={selected.has(name)}
            onClick={() => toggle(name)}
          >
            {name}
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}

      <button
        type="button"
        className="signup-continue"
        onClick={finish}
        disabled={selected.size < MIN || saving}
      >
        {saving ? "Saving..." : "Continue"}
      </button>
    </div>
  );
}
