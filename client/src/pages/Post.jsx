import { useState } from "react";
import CommentForm from "../components/CommentForm";
import CommentList from "../components/CommentList";

function Post() {
 const [comments, setComments] = useState([
    {
        _id: "1",
        content: "Nice post!",
        parentCommentId: null
    },
    {
        _id: "2",
        content: "I agree!",
        parentCommentId: "1"
    }
 ]);

 const addComment = (content, parentCommentId = null) => {
    const newComment = {
        _id: crypto.randomUUID(),
        content: content,
        parentCommentId: parentCommentId
    };

    setComments((prev) => [...prev, newComment]);
  };

  const deleteComment = (commentId) => {
    setComments((prev) =>
        prev.map((comment) =>
            comment._id === commentId
                ? { ...comment, content: "[deleted]", isDeleted: true }
                : comment
        )
    );
  };
  
  const editComment = (commentId, newContent) => {
    setComments((prev) =>
        prev.map((comment) =>
            comment._id === commentId
                ? { ...comment, content: newContent }
                : comment
        )
     );
   };
 return (
    <div>
        <CommentForm onSubmit={addComment} />
        <CommentList
            comments={comments}
            onReply={addComment}
            onDelete={deleteComment}
            onEdit={editComment}
        />
    </div>
  );
}

export default Post;