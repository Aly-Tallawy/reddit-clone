import { useState } from "react";

const roll = () => Math.floor(Math.random() * 100) + 1; // 1..100

// Guess if the next number is higher or lower. Score = streak of right guesses.
// best / submit come from the game page (scores are saved in the database).
export default function HigherLower({ best, submit }) {
  const [current, setCurrent] = useState(roll);
  const [streak, setStreak] = useState(0);
  const [message, setMessage] = useState("Will the next number be higher or lower?");
  const [mood, setMood] = useState("start"); // start | right | wrong (colours the bubble)
  const [record, setRecord] = useState(false);

  const over = mood === "wrong";

  const guess = (higher) => {
    let next = roll();
    while (next === current) next = roll(); // no ties
    const right = higher ? next > current : next < current;

    if (right) {
      setStreak(streak + 1);
      setMessage(`Yes! It was ${next}.`);
      setMood("right");
    } else {
      setMessage(`Oops, it was ${next}. Streak: ${streak}.`);
      if (streak > 0) submit(streak).then(setRecord); // a streak of 0 is never a record
      setMood("wrong");
    }
    setCurrent(next);
  };

  const restart = () => {
    setCurrent(roll());
    setStreak(0);
    setMood("start");
    setRecord(false);
    setMessage("Will the next number be higher or lower?");
  };

  return (
    <div className="game-box">
      <div className="game-scores">
        <span className="game-chip">Streak <b>{streak}</b></span>
        <span className="game-chip">Best <b>{best ?? 0}</b></span>
      </div>

      {/* key makes the bubble "pop" again every time the number changes */}
      <div key={current} className={`hl-bubble hl-${mood}`} aria-live="polite">
        {current}
      </div>
      <p className="game-message" aria-live="polite">
        {message}{record && <b className="game-record"> New best!</b>}
      </p>

      {over ? (
        <button type="button" className="game-btn" onClick={restart}>Play again</button>
      ) : (
        <div className="game-row">
          <button type="button" className="game-btn game-btn-green" onClick={() => guess(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 4 14h5v6h6v-6h5z" fill="currentColor" /></svg>
            Higher
          </button>
          <button type="button" className="game-btn game-btn-orange" onClick={() => guess(false)}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20 4 10h5V4h6v6h5z" fill="currentColor" /></svg>
            Lower
          </button>
        </div>
      )}
    </div>
  );
}
