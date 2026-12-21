import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import CommunitySearch from "../components/CommunitySearch";
import MediaUploader from "../components/MediaUploader";
import "../styles/posts.css";

const TITLE_MAX = 300;
const URL_PATTERN = /^https?:\/\/\S+$/i;

const TABS = [
  { value: "text", label: "Text" },
  { value: "media", label: "Images & Video" },
  { value: "link", label: "Link" },
  { value: "poll", label: "Poll", disabled: true },
];

export default function CreatePost() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [type, setType] = useState("text");
  const [community, setCommunity] = useState(
    searchParams.get("community") || "",
  );
  const [communityId, setCommunityId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [mediaItems, setMediaItems] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const urlIsValid = URL_PATTERN.test(url.trim());
  const mediaReady =
    mediaItems.length > 0 && mediaItems.every((i) => i.status === "done");
  const contentReady =
    type === "text" ||
    (type === "link" && urlIsValid) ||
    (type === "media" && mediaReady);
  const canSubmit = community && title.trim() && contentReady && !submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError("");
    setSubmitting(true);
    try {
      const payload = { type, communityId, community, title: title.trim() };
      if (type === "text") payload.body = body;
      else if (type === "link") payload.url = url.trim();
      else {
        payload.media = mediaItems.map((i) => i.result);
        payload.body = body; // optional text under the pictures
      }

      const data = await api("/posts", { method: "POST", body: payload });
      // Like Reddit, open the new post right away.
      navigate(`/post/${data.post._id}`);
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

      <div className="create-tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={type === tab.value}
            className={type === tab.value ? "active" : ""}
            disabled={tab.disabled}
            title={tab.disabled ? "Not available yet" : undefined}
            onClick={() => setType(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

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

        {type === "text" ? (
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={8}
            maxLength={40000}
            placeholder="Body text (optional)"
            aria-label="Body"
          />
        ) : type === "media" ? (
          <>
            <MediaUploader items={mediaItems} onChange={setMediaItems} />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              maxLength={40000}
              placeholder="Body text (optional)"
              aria-label="Body"
            />
          </>
        ) : (
          <div className="create-field">
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Link URL*"
              aria-label="Link URL"
              required
            />
            {url && !urlIsValid && (
              <span className="post-error">
                Link must start with http:// or https://
              </span>
            )}
          </div>
        )}

        {error && <p className="post-error">{error}</p>}

        <div className="create-actions">
          <button
            type="submit"
            className="post-btn post-btn-primary"
            disabled={!canSubmit}
          >
            {submitting
              ? "Posting..."
              : type === "media" &&
                  mediaItems.some((i) => i.status === "uploading")
                ? "Uploading..."
                : "Post"}
          </button>
        </div>
      </form>
    </div>
  );
}