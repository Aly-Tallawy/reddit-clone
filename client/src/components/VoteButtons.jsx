import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { publish } from '../utils/viewEvents';
import '../styles/votes.css';

const compact = (n) =>
  Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n);

function Arrow({ filled, down }) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"
         style={{ transform: down ? 'rotate(180deg)' : 'none' }}>
      <path d="M10 2 L2 11 H6.5 V18 H13.5 V11 H18 Z"
            fill={filled ? 'currentColor' : 'none'} stroke="currentColor"
            strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export default function VoteButtons({
  postId,
  commentId,
  onVoteChange,
  onPostUnavailable,
  initialScore = 0,
  initialVote = 0,
  initialUps = 0,
  initialDowns = 0,
  showRatio = false,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // saved = what the server last confirmed, vote = what the user wants right now
  const [saved, setSaved] = useState({ score: initialScore, vote: initialVote, ups: initialUps, downs: initialDowns });
  const [vote, setVote] = useState(initialVote);
  const [error, setError] = useState('');
  const [popped, setPopped] = useState(0); // which arrow is animating: 1, -1 or 0
  const [roll, setRoll] = useState(0); // direction the score last moved

  // refs always hold the latest values, even between fast clicks
  const savedRef = useRef(saved);
  const voteRef = useRef(vote);
  const sending = useRef(false);

  // Apply incoming votes before another click can change the pending choice.
  useLayoutEffect(() => {
    savedRef.current = { score: initialScore, vote: initialVote, ups: initialUps, downs: initialDowns };
    voteRef.current = initialVote;
    setSaved(savedRef.current);
    setVote(initialVote);
  }, [initialScore, initialVote, initialUps, initialDowns]);

  // Sends one request at a time; if the user clicked again meanwhile, sends the newest choice next.
  const sync = async () => {
    if (sending.current) return;
    sending.current = true;
    const path = commentId ? `/comments/${commentId}/vote` : `/votes/${postId}`;
    const before = savedRef.current;
    try {
      while (voteRef.current !== savedRef.current.vote) {
        const wanted = voteRef.current;
        const data = await api(path, { method: 'POST', body: { value: wanted } });
        savedRef.current = { score: data.score, vote: data.myVote, ups: data.upvotes ?? 0, downs: data.downvotes ?? 0 };
        setSaved(savedRef.current);
        if (data.myVote !== wanted) break; // server disagreed, stop trying
      }
    } catch (err) {
      voteRef.current = savedRef.current.vote;
      setVote(voteRef.current);
      if (postId && err.status === 404 && onPostUnavailable) {
        onPostUnavailable();
        return;
      }
      setError('Vote failed');
    } finally {
      sending.current = false;
    }
    // Publish only the last confirmed vote, even if a later click failed.
    if (commentId && savedRef.current !== before) {
      onVoteChange?.(commentId, savedRef.current.score, savedRef.current.vote);
    } else if (postId && savedRef.current !== before) {
      const { score, vote: myVote } = savedRef.current;
      publish('post-stats', { postId, userId: user._id, score, myVote });
    }
  };

  const cast = (direction) => {
    if (!user) {
      return navigate('/login', commentId
        ? { state: { from: location, returnOnCancel: true } }
        : undefined);
    }

    const next = voteRef.current === direction ? 0 : direction;
    setRoll(Math.sign(next - voteRef.current));
    if (next !== 0) setPopped(next);
    voteRef.current = next;
    setVote(next);
    setError('');
    sync();
  };

  // shown right away, before the server answers: swap my old vote for my new one
  const score = saved.score + (vote - saved.vote);
  const ups = saved.ups - (saved.vote === 1) + (vote === 1);
  const downs = saved.downs - (saved.vote === -1) + (vote === -1);
  // comments don't send their up/down counts, so no percentage for them
  const ratio = !commentId && ups + downs ? Math.round((ups / (ups + downs)) * 100) : null;
  const tone = vote === 1 ? ' up' : vote === -1 ? ' down' : '';
  const rollClass = roll > 0 ? ' roll-up' : roll < 0 ? ' roll-down' : '';

  return (
    <div className="vote-col">
      <button type="button" className={`vote-arrow up${vote === 1 ? ' active' : ''}${popped === 1 ? ' pop' : ''}`}
              aria-label="Upvote" aria-pressed={vote === 1} onClick={() => cast(1)}
              onAnimationEnd={() => setPopped(0)}>
        <Arrow filled={vote === 1} />
      </button>
      <span key={score} className={`vote-score${tone}${rollClass}`}
            title={ratio !== null ? `${ratio}% upvoted` : undefined}>
        {compact(score)}
      </span>
      <button type="button" className={`vote-arrow down${vote === -1 ? ' active' : ''}${popped === -1 ? ' pop' : ''}`}
              aria-label="Downvote" aria-pressed={vote === -1} onClick={() => cast(-1)}
              onAnimationEnd={() => setPopped(0)}>
        <Arrow filled={vote === -1} down />
      </button>
      {showRatio && ratio !== null && <span className="vote-ratio">{ratio}% upvoted</span>}
      {error && <span className="vote-error" role="alert">{error}</span>}
    </div>
  );
}
