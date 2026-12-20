import HigherLower from "./HigherLower";
import MemoryMatch from "./MemoryMatch";
import QuickClick from "./QuickClick";

// Add a game here and it shows up in the sidebar and at /games/<id>.
// Its logo is drawn in GameLogo.jsx under the same id, and the server must
// list it too (server/src/controllers/gameController.js) to accept scores.
// format: how a score is shown on the leaderboard.
const GAMES = [
  {
    id: "memory-match",
    name: "Memory Match",
    tagline: "Find all 6 pairs",
    format: (n) => `${n} moves`,
    Component: MemoryMatch,
  },
  {
    id: "higher-lower",
    name: "Higher or Lower",
    tagline: "Build the longest streak",
    format: (n) => `streak ${n}`,
    Component: HigherLower,
  },
  {
    id: "quick-click",
    name: "Quick Click",
    tagline: "Test your reaction time",
    format: (n) => `${n} ms`,
    Component: QuickClick,
  },
];

export default GAMES;
