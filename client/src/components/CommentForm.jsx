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

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!content.trim()) return;

    onSubmit(content.trim());
    setContent("");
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
        />
       {isExpanded && (
        <div className="comment-form-actions">
            <button
                type="button"
                className="comment-cancel"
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
                disabled={!content.trim()}
            >
                {submitLabel}
            </button>
        </div>
      )}
    </form>
  );
}

export default CommentForm;
