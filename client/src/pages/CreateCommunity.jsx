import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { notifyCommunitiesChanged } from "../utils/communityEvents";
import "../styles/CreateCommunity.css";

const NAME_MAX = 21;
const DESC_MAX = 500;

// The same list as the enum in server/src/models/Community.js.
// If you add one there, add it here too.
const TOPICS = [
  "Anime & Cosplay", "Art", "Business & Finance", "Collectibles & Other Hobbies",
  "Education & Career", "Fashion & Beauty", "Food & Drinks", "Games", "Health",
  "Home & Garden", "Humanities & Law", "Identity & Relationships", "Internet Culture",
  "Movies & TV", "Music", "Nature & Outdoors", "News & Politics", "Places & Travel",
  "Pop Culture", "Q&As & Stories", "Reading & Writing", "Sciences", "Spooky",
  "Sports", "Technology", "Vehicles", "Wellness", "Adult Content", "Mature Topics",
];

export default function CreateCommunity() {
  const [step, setStep] = useState(1); // 1 = subject, 2 = name and description
  const [topic, setTopic] = useState("");
  const [isMature, setIsMature] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (event) => {
    event.preventDefault(); // stops the browser reloading the whole page
    setError("");
    setSaving(true);

    try {
      const data = await api("/communities", {
        method: "POST",
        body: {
          name: name.trim(),
          description: description.trim(),
          topic,
          isMature,
        },
      });
      notifyCommunitiesChanged(); // the new community appears in the sidebar
      navigate(`/r/${data.community.name}`);
    } catch (err) {
      setError(err.message); // the server's own message
      setSaving(false);
    }
  };

  const canCreate = name.trim().length >= 3 && description.trim().length > 0;

  return (
    <div className="create-community">
      <form className="cc-card" onSubmit={handleSubmit}>
        {step === 1 && (
          <>
            <h1>What will your community be about?</h1>
            <p className="cc-lead">Choose a topic. It helps people find your community.</p>

            <div className="cc-topics">
              {TOPICS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={topic === item ? "cc-topic on" : "cc-topic"}
                  onClick={() => setTopic(item)}
                  aria-pressed={topic === item}
                >
                  {item}
                </button>
              ))}
            </div>

            <label className="cc-switch">
              <input
                type="checkbox"
                checked={isMature}
                onChange={(event) => setIsMature(event.target.checked)}
              />
              <span className="cc-track" aria-hidden="true"></span>
              <span className="cc-switchtext">
                <strong>Mature (18+)</strong>
                <span>Members must be over 18 to take part</span>
              </span>
            </label>
          </>
        )}

        {step === 2 && (
          <>
            <h1>Tell us about your community</h1>
            <p className="cc-lead">A name and description help people understand what it is about.</p>

            <div className="cc-cols">
              <div className="cc-fields">
                <label className="cc-label" htmlFor="cc-name">Community name</label>
                <div className="cc-namebox">
                  <span className="cc-prefix">r/</span>
                  <input
                    id="cc-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={NAME_MAX}
                    placeholder="Asu_Eng"
                    autoFocus
                  />
                </div>
                <span className="cc-counter">{NAME_MAX - name.length} characters left</span>

                <label className="cc-label" htmlFor="cc-desc">Description</label>
                <textarea
                  id="cc-desc"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={DESC_MAX}
                  rows={5}
                />
                <span className="cc-counter">{DESC_MAX - description.length} characters left</span>
              </div>

              <aside className="cc-preview">
                <div className="cc-pbanner"></div>
                <div className="cc-picon">{(name.trim() || "?").charAt(0).toUpperCase()}</div>
                <div className="cc-pname">r/{name.trim() || "communityname"}</div>
                <div className="cc-pmeta">1 member</div>
                <p className="cc-pdesc">{description.trim() || "Your community description"}</p>
                <div className="cc-ptags">
                  {topic && <span className="cc-tag">{topic}</span>}
                  {isMature && <span className="cc-tag mature">18+</span>}
                </div>
              </aside>
            </div>
          </>
        )}

        {error && <p className="error cc-error">{error}</p>}

        <div className="cc-foot">
          <div className="cc-dots" aria-hidden="true">
            <span className={step === 1 ? "on" : ""}></span>
            <span className={step === 2 ? "on" : ""}></span>
          </div>

          {step === 1 ? (
            <button
              type="button"
              className="cc-btn solid"
              onClick={() => setStep(2)}
              disabled={!topic}
            >
              Next
            </button>
          ) : (
            <>
              <button type="button" className="cc-btn" onClick={() => setStep(1)}>
                Back
              </button>
              <button type="submit" className="cc-btn solid" disabled={saving || !canCreate}>
                {saving ? "Creating..." : "Create Community"}
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
