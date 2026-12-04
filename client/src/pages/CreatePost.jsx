import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import CommunitySearch from "../components/CommunitySearch";
import "../styles/posts.css";

const TITLE_MAX = 300;

export default function CreatePost() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [community, setCommunity] = useState(
    searchParams.get("community") || "",
  );
  const [communityId, setCommunityId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = community.trim() && title.trim() && !submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError("");
    setSubmitting(true);
    try {
      await api("/posts", {
        method: "POST",
        body: {
          communityId,
          community: community.trim(),
          title: title.trim(),
          body,
        },
      });
      navigate("/");
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <div className="post-ui create-post">
      <h1>Create post</h1>

      <CommunitySearch
        value={community}
        onChange={(name, picked) => {
          setCommunity(name);
          setCommunityId(picked ? picked._id : "");
        }}
      />

      <form onSubmit={handleSubmit} className="create-form">
        <div className="create-field">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={TITLE_MAX}
            placeholder="Title*"
            aria-label="Title"
            required
          />
          <span className="create-counter">
            {title.length}/{TITLE_MAX}
          </span>
        </div>

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={8}
          maxLength={40000}
          placeholder="Body text (optional)"
          aria-label="Body"
        />

        {error && <p className="post-error">{error}</p>}

        <div className="create-actions">
          <button
            type="submit"
            className="post-btn post-btn-primary"
            disabled={!canSubmit}
          >
            {submitting ? "Posting..." : "Post"}
          </button>
        </div>
      </form>
    </div>
  );
}
