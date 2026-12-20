import { useState } from "react";

// Each symbol gets its own cartoon colour.
const SYMBOLS = [
  { symbol: "★", color: "#f59e0b" },
  { symbol: "●", color: "#3b82f6" },
  { symbol: "▲", color: "#22c55e" },
  { symbol: "◆", color: "#a855f7" },
  { symbol: "♥", color: "#f43f5e" },
  { symbol: "♣", color: "#14b8a6" },
];

// 12 face-down cards (6 pairs) in random order.
const newDeck = () =>
  [...SYMBOLS, ...SYMBOLS]
    .map((face) => ({ ...face, sort: Math.random() }))
    .sort((a, b) => a.sort - b.sort)
    .map(({ symbol, color }, id) => ({ id, symbol, color }));

// Flip two cards; matching pairs stay up. Score = moves used (fewer is better).
// best / submit come from the game page (scores are saved in the database).
export default function MemoryMatch({ best, submit }) {
  const [deck, setDeck] = useState(newDeck);
  const [open, setOpen] = useState([]);      // ids of the 1-2 cards turned up now
  const [matched, setMatched] = useState([]); // ids of cards already paired
  const [moves, setMoves] = useState(0);
  const [record, setRecord] = useState(false);

  const won = matched.length === deck.length;

  const flip = (card) => {
    if (open.length === 2 || open.includes(card.id) || matched.includes(card.id)) return;
    const nowOpen = [...open, card.id];
    setOpen(nowOpen);
    if (nowOpen.length < 2) return;

    const used = moves + 1;
    setMoves(used);
    const [a, b] = nowOpen.map((id) => deck[id]);
    if (a.symbol === b.symbol) {
      const nowMatched = [...matched, a.id, b.id];
      setMatched(nowMatched);
      setOpen([]);
      if (nowMatched.length === deck.length) submit(used).then(setRecord);
    } else {
      setTimeout(() => setOpen([]), 800); // show the wrong pair briefly
    }
  };

  const restart = () => {
    setDeck(newDeck());
    setOpen([]);
    setMatched([]);
    setMoves(0);
    setRecord(false);
  };

  return (
    <div className="game-box">
      <div className="game-scores">
        <span className="game-chip">Moves <b>{moves}</b></span>
        <span className="game-chip">Best <b>{best ?? "–"}</b></span>
      </div>

      <div className="mm-grid">
        {deck.map((card) => {
          const up = open.includes(card.id) || matched.includes(card.id);
          const done = matched.includes(card.id);
          return (
            <button
              key={card.id}
              type="button"
              className={`mm-card${up ? " mm-up" : ""}${done ? " mm-done" : ""}`}
              onClick={() => flip(card)}
              aria-label={up ? `Card ${card.symbol}` : "Hidden card"}
            >
              <span className="mm-inner">
                <span className="mm-face mm-back" aria-hidden="true">?</span>
                <span className="mm-face mm-front" style={{ color: card.color }} aria-hidden="true">
                  {up ? card.symbol : ""}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {won && (
        <>
          <p className="game-message game-win" aria-live="polite">
            All pairs found in {moves} moves!{record ? " New best!" : ""}
          </p>
          <button type="button" className="game-btn" onClick={restart}>Play again</button>
        </>
      )}
    </div>
  );
}
