import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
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

export default function VoteButtons({ postId, commentId, initialScore = 0, initialVote = 0 }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [score, setScore] = useState(initialScore);
  const [vote, setVote] = useState(initialVote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setScore(initialScore);
    setVote(initialVote);
  }, [initialScore, initialVote]);

  const cast = async (direction) => {
    if (!user) {
      return navigate('/login', commentId
        ? { state: { from: location, returnOnCancel: true } }
        : undefined);
    }
    if (busy) return;

    const next = vote === direction ? 0 : direction;
    const previous = { score, vote };

    // update the screen first, fix it if the server disagrees
    setError('');
    setScore(score + (next - vote));
    setVote(next);
    setBusy(true);
    try {
      const path = commentId ? `/comments/${commentId}/vote` : `/votes/${postId}`;
      const data = await api(path, { method: 'POST', body: { value: next } });
      setScore(data.score);
      setVote(data.myVote);
    } catch {
      setScore(previous.score);
      setVote(previous.vote);
      setError('Vote failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="vote-col">
      <button type="button" className={`vote-arrow up${vote === 1 ? ' active' : ''}`}
              aria-label="Upvote" aria-pressed={vote === 1} onClick={() => cast(1)}>
        <Arrow filled={vote === 1} />
      </button>
      <span className={`vote-score${vote === 1 ? ' up' : vote === -1 ? ' down' : ''}`}>
        {compact(score)}
      </span>
      <button type="button" className={`vote-arrow down${vote === -1 ? ' active' : ''}`}
              aria-label="Downvote" aria-pressed={vote === -1} onClick={() => cast(-1)}>
        <Arrow filled={vote === -1} down />
      </button>
      {error && <span className="vote-error" role="alert">{error}</span>}
    </div>
  );
}
