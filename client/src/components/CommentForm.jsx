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
        aria-label={placeholder}
        placeholder={placeholder}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onFocus={() => setIsExpanded(true)}
        disabled={isSubmitting}
      />

      {isExpanded && (
        <div className="comment-form-actions">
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