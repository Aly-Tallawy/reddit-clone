import { useState } from "react";
import "../styles/comments.css";

function CommentForm({
  onSubmit,
  onCancel,
  placeholder = "Join the conversation",
  initialContent = "",
  submitLabel = "Comment",
}) {
  const [content, setContent] = useState(initialContent);
  const [isExpanded, setIsExpanded] = useState(Boolean(onCancel));
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!content.trim() || isSubmitting) return;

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
        onChange={(e) => setContent(e.target.value)}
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
          <span className="comment-media-icons" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="2" y="2" width="16" height="16" rx="3" />
              <circle cx="7" cy="7" r="1.5" />
              <path d="m3 16 5-5 2 2 3-4 5 5" strokeLinejoin="round" />
            </svg>
            <span>GIF</span>
          </span>
          <button
            type="button"
            className="comment-cancel"
            disabled={isSubmitting}
            onClick={() => {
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
            disabled={!content.trim() || isSubmitting}
          >
            {isSubmitting ? "Saving..." : submitLabel}
          </button>
        </div>
      )}
    </form>
  );
}

export default CommentForm;
