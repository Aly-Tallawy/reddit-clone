import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import '../styles/ai.css';

export default function SummarizeButton({ postId }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState('idle');
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);

  const summarize = async () => {
    if (!user) return navigate('/login');
    // already have it, just show it again
    if (status === 'done') return setOpen(true);

    setStatus('loading');
    try {
      const data = await api(`/ai/summarize/${postId}`, { method: 'POST' });
      setText(data.summary);
      setStatus('done');
      setOpen(true);
    } catch (err) {
      setText(err.message);
      setStatus('error');
    }
  };

  if (open) {
    return (
      <div className="ai-summary">
        <div className="ai-summary-head">
          <span className="ai-summary-title">AI summary</span>
          <button type="button" className="ai-close" onClick={() => setOpen(false)} aria-label="Close summary">
            ×
          </button>
        </div>
        <p>{text}</p>
      </div>
    );
  }

  const label = status === 'loading' ? 'Summarizing…' : status === 'done' ? 'Show summary' : 'Summarize';

  return (
    <div>
      <button type="button" className="ai-btn" onClick={summarize} disabled={status === 'loading'}>
        {label}
      </button>
      {status === 'error' && <p className="ai-error">{text}</p>}
    </div>
  );
}