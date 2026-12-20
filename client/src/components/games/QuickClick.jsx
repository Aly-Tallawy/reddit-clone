import { useEffect, useRef, useState } from "react";

// A little picture for each state of the pad.
const PICTURES = {
  waiting: ( // hourglass
    <path d="M18 10h28M18 54h28M22 10c0 14 20 14 20 22s-20 8-20 22M42 10c0 14-20 14-20 22s20 8 20 22" />
  ),
  go: ( // lightning bolt
    <path d="M36 6 16 36h14l-4 22 22-32H34z" fill="#facc15" />
  ),
  early: ( // stop hand
    <path d="M22 34V16a3 3 0 0 1 6 0v14M28 28V12a3 3 0 0 1 6 0v16M34 28V14a3 3 0 0 1 6 0v18M40 32v-8a3 3 0 0 1 6 0v14c0 10-6 16-14 16s-12-4-16-12l-4-8a3 3 0 0 1 5-3l3 4" />
  ),
};

// Reaction test: wait for green, then click. Score = milliseconds (lower is better).
// States: idle -> waiting (red) -> go (green) -> done   (or "early" if clicked too soon)
// best / submit come from the game page (scores are saved in the database).
export default function QuickClick({ best, submit }) {
  const [state, setState] = useState("idle");
  const [time, setTime] = useState(null);
  const [record, setRecord] = useState(false);
  const timer = useRef(null);
  const shownAt = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []); // stop the timer on leave

  const click = () => {
    if (state === "waiting") {
      clearTimeout(timer.current);
      setState("early");
      return;
    }
    if (state === "go") {
      const ms = Math.round(performance.now() - shownAt.current);
      setTime(ms);
      submit(ms).then(setRecord);
      setState("done");
      return;
    }
    // idle, done or early: start a new round after a random 1.5-4 s wait
    setRecord(false);
    setState("waiting");
    timer.current = setTimeout(() => {
      shownAt.current = performance.now();
      setState("go");
    }, 1500 + Math.random() * 2500);
  };

  const label = {
    idle: "Click to start",
    waiting: "Wait for green…",
    go: "CLICK!",
    early: "Too soon! Click to try again",
    done: `${time} ms${record ? " – new best!" : "."} Click to go again`,
  }[state];

  return (
    <div className="game-box">
      <div className="game-scores">
        <span className="game-chip">Last <b>{time !== null ? `${time} ms` : "–"}</b></span>
        <span className="game-chip">Best <b>{best !== null ? `${best} ms` : "–"}</b></span>
      </div>

      <button type="button" className={`qc-pad qc-${state}`} onClick={click}>
        {PICTURES[state] && (
          <svg className="qc-picture" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
            <g fill="none" stroke="#1b1b1b" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
              {PICTURES[state]}
            </g>
          </svg>
        )}
        <span aria-live="polite">{label}</span>
      </button>
    </div>
  );
}
