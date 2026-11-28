import { useState } from "react";
function CommentForm({ onSubmit, placeholder = "Join the conversation", initialContent = "" }) 
{
  const [content, setContent] = useState(initialContent);

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!content.trim()) return;

    onSubmit(content.trim());
    setContent("");
  };

  return (
    <form onSubmit={handleSubmit}>
        <textarea 
          placeholder={placeholder}
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <button type="submit">Comment</button>
    </form>
  );
}

export default CommentForm;