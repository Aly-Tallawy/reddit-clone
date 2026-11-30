import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import "../styles/CreateCommunity.css";

const NAME_MAX = 21;
const DESC_MAX = 500;

export default function CreateCommunity() {
  // Each useState is one box the page remembers while you type.
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate(); // lets us move to another page in code

  const handleSubmit = async (event) => {
    event.preventDefault(); // stops the browser reloading the whole page
    setError("");
    setSaving(true); // button greys out, so it cannot be clicked twice

    try {
      const data = await api("/communities", {
        method: "POST",
        body: { name: name.trim(), description: description.trim() },
      });
      navigate(`/r/${data.community.name}`); // go to the new community
    } catch (err) {
      setError(err.message); // show the server's own message
      setSaving(false); // let them fix it and try again
    }
  };

  return (
    <div className="create-community">
      <h1>Create a community</h1>
      <p className="muted">The name cannot be changed later.</p>

      <form className="cc-form" onSubmit={handleSubmit}>
        <label>
          Name
          <div className="cc-name-box">
            <span className="cc-prefix">r/</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={NAME_MAX}
              placeholder="Asu_Eng"
              autoFocus
            />
          </div>
          <span className="cc-counter">
            {NAME_MAX - name.length} characters left
          </span>
        </label>

        <label>
          Description (optional)
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={DESC_MAX}
            rows={4}
          />
          <span className="cc-counter">
            {DESC_MAX - description.length} characters left
          </span>
        </label>

        {error && <p className="error">{error}</p>}

        <button
          type="submit"
          className="cc-submit"
          disabled={saving || name.trim().length < 3}
        >
          {saving ? "Creating..." : "Create community"}
        </button>
      </form>
    </div>
  );
}
