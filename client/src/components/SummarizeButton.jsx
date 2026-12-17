import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BASE_URL } from '../api';
import { useAuth } from '../context/AuthContext';
import '../styles/ai.css';

// Reads the server's event stream and hands each piece of text to onText.
async function streamSummary(postId, lang, onText, signal) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${BASE_URL}/ai/summarize/${postId}/stream?lang=${lang}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || 'Request failed');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop();
    for (const event of events) {
      if (!event.startsWith('data: ')) continue;
      const data = JSON.parse(event.slice(6));
      if (data.error) throw new Error(data.error);
      if (data.text) onText(data.text);
    }
  }
}

export default function SummarizeButton({ postId }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [lang, setLang] = useState('en');
  const [texts, setTexts] = useState({ en: '', ar: '' });
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const request = useRef(null);

  // cancel a running stream if the post is closed or left
  useEffect(() => () => request.current?.abort(), []);

  const load = async (nextLang) => {
    setLang(nextLang);
    setError('');
    if (texts[nextLang]) return setStatus('done'); // already have this language

    request.current?.abort();
    request.current = new AbortController();
    setTexts((t) => ({ ...t, [nextLang]: '' }));
    setStatus('loading');
    try {
      await streamSummary(
        postId,
        nextLang,
        (piece) => {
          setStatus('streaming');
          setTexts((t) => ({ ...t, [nextLang]: t[nextLang] + piece }));
        },
        request.current.signal
      );
      setStatus('done');
    } catch (err) {
      if (err.name === 'AbortError') return;
      setTexts((t) => ({ ...t, [nextLang]: '' }));
      setError(err.message);
      setStatus('error');
    }
  };

  const openSummary = () => {
    if (!user) return navigate('/login');
    setOpen(true);
    if (!texts[lang]) load(lang);
  };

  const close = () => {
    // closing mid-way throws away the half-written summary
    if (status === 'loading' || status === 'streaming') {
      request.current?.abort();
      setTexts((t) => ({ ...t, [lang]: '' }));
      setStatus('idle');
    }
    setOpen(false);
  };

  if (!open) {
    return (
      <button type="button" className="ai-btn" onClick={openSummary}>
        {texts[lang] ? 'Show summary' : 'Summarize'}
      </button>
    );
  }

  const busy = status === 'loading' || status === 'streaming';

  return (
    <div className="ai-summary">
      <div className="ai-summary-head">
        <span className="ai-summary-title">AI summary</span>
        <div className="ai-tools">
          <div className="ai-lang" role="group" aria-label="Summary language">
            <button type="button" className={lang === 'en' ? 'on' : ''} aria-pressed={lang === 'en'}
                    disabled={busy} onClick={() => load('en')}>EN</button>
            <button type="button" className={lang === 'ar' ? 'on' : ''} aria-pressed={lang === 'ar'}
                    disabled={busy} onClick={() => load('ar')}>العربية</button>
          </div>
          <button type="button" className="ai-close" onClick={close} aria-label="Close summary">×</button>
        </div>
      </div>

      {status === 'loading' && <p className="ai-wait">Summarizing…</p>}
      {status === 'error' && <p className="ai-error">{error}</p>}
      {texts[lang] && (
        <p dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} aria-live="polite"
           className={status === 'streaming' ? 'ai-typing' : ''}>
          {texts[lang]}
        </p>
      )}
    </div>
  );
}
