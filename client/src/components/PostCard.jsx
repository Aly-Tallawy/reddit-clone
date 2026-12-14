import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import VoteButtons from './VoteButtons';
import '../styles/posts.css';

export function timeAgo(date) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date)) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min. ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr. ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days > 1 ? 's' : ''} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} mo. ago`;
  return `${Math.floor(days / 365)} yr. ago`;
}

export default function PostCard({ post: initialPost, full = false, showCommunity = true, canModerate = false, onDeleted, onEdited, commentCount }) {
  const { user } = useAuth();
  const [post, setPost] = useState(initialPost);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isAuthor = Boolean(user && post.author && post.author._id === user._id);
  const postPath = `/post/${post._id}`;

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const data = await api(`/posts/${post._id}`, { method: 'PATCH', body: { body: draft } });
      const updatedPost = { ...post, body: data.post.body, edited: true };
      setPost(updatedPost);
      onEdited?.(updatedPost);
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this post? This cannot be undone.')) return;
    try {
      await api(`/posts/${post._id}`, { method: 'DELETE' });
      onDeleted?.(post._id);
    } catch (err) {
      setError(err.message);
    }
  };

  const author = post.author ? (
    <Link to={`/u/${post.author.username}`} className="post-author">u/{post.author.username}</Link>
  ) : (
    <span className="post-author">[deleted]</span>
  );

  return (
    <article className={full ? 'post-ui post-card post-card-full' : 'post-ui post-card'}>
      <header className="post-meta">
        <div className="post-meta-left">
          {showCommunity && post.community ? (
            <Link to={`/r/${post.community.name}`} className="post-community">r/{post.community.name}</Link>
          ) : (
            author
          )}
          <span className="post-dot">•</span>
          <time dateTime={post.createdAt} title={new Date(post.createdAt).toLocaleString()}>
            {timeAgo(post.createdAt)}
          </time>
          {post.edited && <span className="post-edited">• Edited</span>}
        </div>
      </header>

      <h2 className="post-title">
        {full ? post.title : <Link to={postPath} className="post-title-link">{post.title}</Link>}
      </h2>

      {editing ? (
        <div className="post-edit">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={6} maxLength={40000} autoFocus />
          <div className="post-edit-actions">
            <button className="post-btn post-btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
            <button className="post-btn post-btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      ) : (
        post.body && <p className={`post-body${full ? '' : ' post-body-clamp'}`}>{post.body}</p>
      )}

      {error && <p className="post-error">{error}</p>}

      <footer className="post-actions">
        <VoteButtons postId={post._id} initialScore={post.score} initialVote={post.myVote} />
        {commentCount === undefined ? (
          <Link to={`${postPath}#comments`} className="post-pill">Comments</Link>
        ) : (
          <a href="#comments" className="post-pill" aria-label={`Comments (${commentCount})`}>
            <span className="comment-reply-icon" aria-hidden="true" />
            {commentCount}
          </a>
        )}
        {isAuthor && !editing && (
          <button className="post-pill" onClick={() => { setDraft(post.body); setEditing(true); }}>Edit</button>
        )}
        {(isAuthor || canModerate) && <button className="post-pill" onClick={handleDelete}>Delete</button>}
      </footer>
    </article>
  );
}
