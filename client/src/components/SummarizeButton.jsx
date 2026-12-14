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

  const summarize = async () => {
    if (!user) return navigate('/login');
    setStatus('loading');
    try {
      const data = await api(`/ai/summarize/${postId}`, { method: 'POST' });
      setText(data.summary);
      setStatus('done');
    } catch (err) {
      setText(err.message);
      setStatus('error');
    }
  };

  if (status === 'done') {
    return (
      <div className="ai-summary">
        <div className="ai-summary-title">AI summary</div>
        <p>{text}</p>
      </div>
    );
  }

  return (
    <div>
      <button type="button" className="ai-btn" onClick={summarize} disabled={status === 'loading'}>
        {status === 'loading' ? 'Summarizing…' : 'Summarize'}
      </button>
      {status === 'error' && <p className="ai-error">{text}</p>}
    </div>
  );
}