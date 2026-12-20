import { Link } from "react-router-dom";
import Avatar from "../Avatar";

// Top 10 players of one game. "format" turns a score into text (e.g. "241 ms").
export default function Leaderboard({ board, format, me }) {
  const { top, mine } = board;
  const meInTop = top.some((row) => row.username === me);

  return (
    <section className="lb" aria-labelledby="lb-title">
      <h2 id="lb-title" className="lb-title">Leaderboard</h2>

      {top.length === 0 ? (
        <p className="lb-empty">No scores yet. Be the first!</p>
      ) : (
        <ol className="lb-list">
          {top.map((row) => (
            <li key={row.username} className={`lb-row${row.username === me ? " lb-me" : ""}`}>
              <span className={`lb-rank lb-rank-${row.rank}`}>{row.rank}</span>
              <Avatar user={row} size={32} />
              <Link to={`/u/${row.username}`} className="lb-name">u/{row.username}</Link>
              <span className="lb-score">{format(row.best)}</span>
            </li>
          ))}
        </ol>
      )}

      {/* my own place when I'm not in the top 10 */}
      {mine && !meInTop && (
        <p className="lb-mine">
          You are #{mine.rank} with {format(mine.best)}
        </p>
      )}
    </section>
  );
}
