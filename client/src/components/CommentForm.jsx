import { useCallback, useEffect, useRef, useState } from "react";
import "../styles/comments.css";
import Avatar from "./Avatar";
import useMentions from "./useMentions";

const speechErrors = {
  "not-allowed": "Microphone access denied. Allow access in your browser settings or keep typing.",
  "service-not-allowed": "Speech recognition is blocked by your browser settings.",
  "audio-capture": "No microphone available. Check your input device.",
  "no-speech": "No speech detected. Try again or keep typing.",
  network: "Speech service unavailable. Check your connection and try again.",
  "language-not-supported": "This speech language is unavailable. Try the other language.",
};

function appendSpeech(text, speech) {
  return text && speech && !/\s$/.test(text) ? text + " " + speech : text + speech;
}

// Chrome shares one recognizer across the page. Retire its owner before starting another.
let activeDictation = null;

function useDictation(setContent, hidden) {
  const session = useRef(null);
  const [language, setLanguage] = useState("en-US");
  const [phase, setPhase] = useState("");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");

  const release = useCallback(() => {
    const mic = session.current;
    session.current = null;
    if (activeDictation?.mic === mic) activeDictation = null;
    mic?.abort();
  }, []);

  const reset = useCallback(() => {
    release();
    setPhase("");
    setInterim("");
    setError("");
  }, [release]);

  useEffect(() => {
    if (hidden && session.current) reset();
  }, [hidden, reset]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && session.current) reset();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", reset);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", reset);
      release();
    };
  }, [release, reset]);

  function toggle() {
    if (session.current) {
      if (phase === "Starting…") {
        reset();
        return;
      }
      setPhase("Finishing…");
      try {
        session.current.stop();
      } catch {
        reset();
      }
      return;
    }
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) {
      setError("Speech recognition is unavailable in this browser. Try Chrome or keep typing.");
      return;
    }

    setError("");
    try {
      const mic = new Speech();
      activeDictation?.reset();
      session.current = mic;
      activeDictation = { mic, reset };
      mic.lang = language;
      mic.continuous = true;
      mic.interimResults = true;
      let nextResult = 0;
      mic.onstart = () => {
        if (session.current === mic) setPhase("Listening…");
      };
      mic.onresult = ({ results }) => {
        if (session.current !== mic) return;
        // Results are cumulative. Commit each final index once, leaving drafts editable.
        let confirmed = "";
        while (nextResult < results.length && results[nextResult].isFinal) {
          confirmed = appendSpeech(confirmed, results[nextResult][0].transcript.trim());
          nextResult++;
        }
        if (confirmed) setContent(text => appendSpeech(text, confirmed));
        setInterim(Array.from(results).slice(nextResult).map(r => r[0].transcript.trim()).join(" "));
      };
      mic.onerror = event => {
        if (session.current !== mic) return;
        reset();
        setError(speechErrors[event.error] || "Dictation stopped. Try again or keep typing.");
      };
      mic.onend = () => {
        if (session.current !== mic) return;
        if (activeDictation?.mic === mic) activeDictation = null;
        session.current = null;
        setPhase("");
        setInterim("");
      };
      setPhase("Starting…");
      mic.start();
    } catch (err) {
      reset();
      setError(err.name === "NotAllowedError" ? speechErrors["not-allowed"] : "Could not start dictation. You can still type.");
    }
  }

  return { language, setLanguage, phase, interim, error, toggle, reset };
}

function CommentForm({
  onSubmit,
  onCancel,
  hidden = false,
  placeholder = "Join the conversation",
  initialContent = "",
  submitLabel = "Comment",
}) {
  const [content, setContent] = useState(initialContent);
  const [isExpanded, setIsExpanded] = useState(Boolean(onCancel));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const voice = useDictation(setContent, hidden);
  const mentions = useMentions(content, setContent, hidden || isSubmitting || !!voice.phase);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!content.trim() || isSubmitting || voice.interim) return;

    mentions.close();
    voice.reset();
    setIsSubmitting(true);

    try {
      await onSubmit(content.trim());
      setContent("");
    } catch (error) {
      // Keep the written text if submission fails.
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      className={isExpanded ? "comment-form comment-form-expanded" : "comment-form"}
      onSubmit={handleSubmit}
    >
      <textarea
        dir="auto"
        aria-label={placeholder}
        placeholder={placeholder}
        value={content}
        {...mentions.inputProps}
        onFocus={() => setIsExpanded(true)}
        disabled={isSubmitting}
      />

      {!isExpanded && (
        <svg className="comment-expand-hint" aria-hidden="true" width="12" height="20"
          viewBox="0 0 12 20" fill="currentColor" stroke="currentColor" strokeLinejoin="round">
          <path d="M6 1 1.5 7.5h9Z M6 19l-4.5-6.5h9Z" />
        </svg>
      )}

      {isExpanded && (
        <div className="comment-form-actions">
          {(voice.phase || voice.error) && (
            <div className="comment-speech-status" role="status">
              {voice.error || voice.phase}
              {voice.interim && <bdi dir="auto"> {voice.interim}</bdi>}
            </div>
          )}
          <span className="comment-media-icons">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="2" y="2" width="16" height="16" rx="3" />
              <circle cx="7" cy="7" r="1.5" />
              <path d="m3 16 5-5 2 2 3-4 5 5" strokeLinejoin="round" />
            </svg>
            <span aria-hidden="true">GIF</span>
            <button type="button" className="comment-mic"
              aria-label={voice.phase ? "Stop dictation" : "Start dictation"}
              title={voice.phase ? "Stop dictation" : "Start dictation"}
              disabled={isSubmitting || voice.phase === "Finishing…"} onClick={voice.toggle}>
              {voice.phase ? "■ Stop" : (
                <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <rect x="9" y="2" width="6" height="13" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6" />
                </svg>
              )}
            </button>
            <select className="comment-language" aria-label="Dictation language"
              value={voice.language} disabled={isSubmitting || !!voice.phase}
              onChange={e => voice.setLanguage(e.target.value)}>
              <option value="en-US">English</option>
              <option value="ar-EG" lang="ar">العربية (مصر)</option>
            </select>
          </span>
          <button
            type="button"
            className="comment-cancel"
            disabled={isSubmitting}
            onClick={() => {
              mentions.close();
              voice.reset();
              if (onCancel) {
                onCancel();
                return;
              }
              setContent(initialContent);
              setIsExpanded(false);
            }}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="comment-submit"
            disabled={!content.trim() || isSubmitting || !!voice.interim}
          >
            {isSubmitting ? "Saving..." : submitLabel}
          </button>
        </div>
      )}

      {mentions.suggestions.length > 0 && (
        <ul className="comment-mentions" id={mentions.listId} role="listbox" aria-label="Suggested users">
          {mentions.suggestions.map((user, index) => (
            <li key={user._id} id={`${mentions.listId}-${index}`} role="option"
              aria-selected={index === mentions.index}
              onMouseDown={event => event.preventDefault()}
              onClick={() => mentions.choose(user)}>
              <Avatar user={user} size={26} />
              <bdi dir="ltr">@{user.username}</bdi>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

export default CommentForm;
