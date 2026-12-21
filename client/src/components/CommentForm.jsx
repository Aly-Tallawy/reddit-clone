import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { activeFormats, commentFormats, formatSelection } from "./commentFormatting";
import "../styles/comments.css";
import { checkFile, UPLOAD_RULES, uploadToCloudinary } from "../utils/upload";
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
  isReply = false,
  placeholder = "Join the conversation",
  editing = false,
  initialImage,
  initialContent = "",
  submitLabel = "Comment",
}) {
  const [content, setContent] = useState(initialContent);
  const [isExpanded, setIsExpanded] = useState(Boolean(onCancel));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const picker = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [imageError, setImageError] = useState("");
  const uploaded = useRef(null);
  const [removeImage, setRemoveImage] = useState(false);
  const existingImage = !removeImage && initialImage;
  const canSubmit = (content.trim() || file || existingImage) && !isSubmitting;
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function selectImage(next) {
    const problem = next ? checkFile(next, "post-image") : "";
    setImageError(problem);
    if (problem) return;
    uploaded.current = null;
    setFile(next);
    setPreview("");
  }

  const [formatting, setFormatting] = useState(false);
  const [active, setActive] = useState(new Map());
  const selection = useRef(null);
  const voice = useDictation(setContent, hidden);
  const mentions = useMentions(content, setContent, hidden || isSubmitting || !!voice.phase);

  function updateFormats(input) {
    setActive(activeFormats(input.value, input.selectionStart, input.selectionEnd));
  }

  useLayoutEffect(() => {
    if (formatting) updateFormats(mentions.inputProps.ref.current);
  }, [formatting, content, mentions.inputProps.ref]);

  function applyFormat(marker) {
    const input = mentions.inputProps.ref.current;
    const next = formatSelection(content, input.selectionStart, input.selectionEnd, marker);
    mentions.close();
    // Exiting a typing mode only moves the caret, so React may skip rendering.
    if (next.value === content) {
      input.focus();
      input.setSelectionRange(next.start, next.end);
      updateFormats(input);
      return;
    }
    selection.current = next;
    setContent(next.value);
  }

  useLayoutEffect(() => {
    if (!selection.current) return;
    const input = mentions.inputProps.ref.current;
    input.focus();
    input.setSelectionRange(selection.current.start, selection.current.end);
    updateFormats(input);
    selection.current = null;
  });

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!canSubmit || voice.interim) return;

    mentions.close();
    voice.reset();
    setIsSubmitting(true);

    try {
      if (file && !uploaded.current) {
        setImageError("");
        try {
          uploaded.current = await uploadToCloudinary(file, "post-image");
        } catch (error) {
          setImageError(error.message || "Image upload failed");
          return;
        }
      }
      if (editing) await onSubmit(content.trim(), removeImage);
      else await onSubmit(content.trim(), uploaded.current ?? undefined);
      selectImage(null);
      setContent("");
      setFormatting(false);
    } catch (error) {
      // Keep the written text if submission fails.
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      className={`comment-form${isExpanded ? " comment-form-expanded" : ""}${isReply ? " comment-reply-form" : ""}`}
      onSubmit={handleSubmit}
    >
      {isExpanded && formatting && (
        <div className="comment-format-bar" role="group" aria-label="Text formatting">
          {commentFormats.map(({ label, marker, icon }) => (
            <button key={marker} type="button" title={label} aria-label={label}
              aria-pressed={active.has(marker)}
              disabled={isSubmitting}
              onMouseDown={event => event.preventDefault()}
              onClick={() => applyFormat(marker)}>
              {icon}
            </button>
          ))}
        </div>
      )}
      <textarea
        dir="auto"
        aria-label={placeholder}
        placeholder={placeholder}
        value={content}
        {...mentions.inputProps}
        onSelect={event => {
          mentions.inputProps.onSelect(event);
          if (formatting) updateFormats(event.currentTarget);
        }}
        onFocus={() => setIsExpanded(true)}
        disabled={isSubmitting}
      />

      {imageError && <div role="alert">{imageError}</div>}
      {(preview || existingImage) && (
        <div className="comment-image-preview">
          <img className="comment-image" src={preview || existingImage.url} alt="Selected attachment" />
          <button type="button" className="comment-cancel" disabled={isSubmitting}
            onClick={() => editing ? setRemoveImage(true) : selectImage(null)}>Remove image</button>
        </div>
      )}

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
            {!editing && <>
              <input hidden type="file" ref={picker} accept={UPLOAD_RULES["post-image"].accept}
                onChange={event => {
                  const next = event.target.files[0];
                  event.target.value = "";
                  if (next) selectImage(next);
                }} />
              <button type="button" className="comment-format-toggle" aria-label="Add image"
                title="Add image" disabled={isSubmitting || !!file} onClick={() => picker.current.click()}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect x="2" y="2" width="16" height="16" rx="3" />
                  <circle cx="7" cy="7" r="1.5" />
                  <path d="m3 16 5-5 2 2 3-4 5 5" strokeLinejoin="round" />
                </svg>
              </button>
            </>}
            <button type="button" className="comment-format-toggle" aria-label="Text formatting"
              title="Text formatting" aria-expanded={formatting} disabled={isSubmitting}
              onMouseDown={event => event.preventDefault()}
              onClick={() => {
                mentions.close();
                setFormatting(open => !open);
              }}>
              Aa
            </button>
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
              setFormatting(false);
              selectImage(null);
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
            disabled={!canSubmit || !!voice.interim}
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
