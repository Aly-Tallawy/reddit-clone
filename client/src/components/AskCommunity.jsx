import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";

// RAG step 7: the "Ask the community" box (Home page, right rail).
// Sends the question to POST /api/ask and shows the answer with its sources.
// Citations like [2] in the answer become links to the post they came from.
function AnswerText({ answer, sources }) {
  const byNumber = new Map(sources.map((s) => [s.n, s]));
  // "a [1] b [2]" -> ["a ", "[1]", " b ", "[2]"]
  return answer.split(/(\[\d+\])/g).map((part, i) => {
    const source = byNumber.get(Number(part.slice(1, -1)));
    if (!/^\[\d+\]$/.test(part) || !source) return part;
    return (
      <Link key={i} to={`/post/${source.postId}`} className="ask-cite" title={source.title}>
        {part}
      </Link>
    );
  });
}

export default function AskCommunity() {
  const { user } = useAuth();
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState(null); // { answer, sources }
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setResult(null);
    setLoading(true);
    try {
      setResult(await api("/ask", { method: "POST", body: { question: question.trim() } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rail-card ask-card" aria-labelledby="ask-title">
      <div className="rail-card-head">
        <h2 id="ask-title">Ask the community</h2>
      </div>

      {!user ? (
        <p className="ask-hint">
          <Link to="/login">Log in</Link> to ask a question. Answers come from real posts and comments.
        </p>
      ) : (
        <form className="ask-form" onSubmit={submit}>
          <label htmlFor="ask-input" className="ask-hint">
            Answers come only from posts and comments here, with links to each source.
          </label>
          <textarea
            id="ask-input"
            rows={2}
            maxLength={300}
            placeholder="e.g. How do I keep logins safe?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <button type="submit" disabled={loading || question.trim().length < 5}>
            {loading ? "Searching…" : "Ask"}
          </button>
        </form>
      )}

      {error && <p className="error ask-pad">{error}</p>}

      {result && (
        <div className="ask-result" aria-live="polite">
          <p className="ask-answer">
            <AnswerText answer={result.answer} sources={result.sources} />
          </p>
          {result.sources.length > 0 && (
            <ol className="ask-sources">
              {result.sources.map((s) => (
                <li key={s.n}>
                  <Link to={`/post/${s.postId}`}>
                    <span className="ask-source-n">[{s.n}]</span> {s.title}
                  </Link>
                  <div className="ask-source-meta">
                    {s.kind === "comment" ? "comment" : "post"} by u/{s.author}
                    {s.community && <> in r/{s.community}</>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
