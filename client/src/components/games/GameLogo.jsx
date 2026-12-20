// Cartoon logos for the mini games, drawn as inline SVG (no image files).
// Every logo: a coloured round badge, thick dark outlines, a white shine.
const INK = "#1b1b1b";
const line = { stroke: INK, strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" };

const DRAWINGS = {
  // two playing cards, the front one shows a heart
  "memory-match": (
    <>
      <circle cx="32" cy="32" r="29" fill="#8b5cf6" {...line} />
      <rect x="14" y="16" width="22" height="30" rx="4" fill="#facc15" transform="rotate(-14 25 31)" {...line} />
      <rect x="28" y="17" width="22" height="30" rx="4" fill="#ffffff" transform="rotate(12 39 32)" {...line} />
      <path d="M39 38c-6-4-8-7-8-10a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 3-2 6-8 10z" fill="#f43f5e" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    </>
  ),
  // a green up arrow and an orange down arrow
  "higher-lower": (
    <>
      <circle cx="32" cy="32" r="29" fill="#38bdf8" {...line} />
      <path d="M22 12 34 28h-7v18h-10V28h-7z" fill="#4ade80" {...line} />
      <path d="M42 52 30 36h7V18h10v18h7z" fill="#fb923c" {...line} />
    </>
  ),
  // a lightning bolt with speed lines
  "quick-click": (
    <>
      <circle cx="32" cy="32" r="29" fill="#22c55e" {...line} />
      <path d="M36 9 18 36h12l-4 19 20-29H34z" fill="#facc15" {...line} />
      <path d="M10 30h6M9 38h8M12 46h5M48 30h6M47 38h8" {...line} fill="none" />
    </>
  ),
};

export default function GameLogo({ id, size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false" className="game-logo">
      {DRAWINGS[id]}
      {/* cartoon shine */}
      <ellipse cx="20" cy="15" rx="7" ry="3.5" fill="#ffffff" opacity="0.45" transform="rotate(-30 20 15)" />
    </svg>
  );
}
