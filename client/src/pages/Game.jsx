import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import GAMES from "../components/games/gameList";
import GameLogo from "../components/games/GameLogo";
import Leaderboard from "../components/games/Leaderboard";
import useGameScore from "../components/games/useGameScore";
import "../styles/games.css";

// /games/:id  -> the game, then its leaderboard.
// Keyed by id so switching games starts everything fresh.
export default function Game() {
  const { id } = useParams();
  const game = GAMES.find((g) => g.id === id);
  if (!game) return <p className="muted">Game not found.</p>;
  return <GameScreen key={id} game={game} />;
}

function GameScreen({ game }) {
  const { user } = useAuth();
  const { best, board, error, submit, loggedIn } = useGameScore(game.id);
  const { id, name, tagline, format, Component } = game;

  return (
    <div className="game-page">
      <header className="game-head">
        <GameLogo id={id} size={72} />
        <div>
          <h1>{name}</h1>
          <p>{tagline}</p>
        </div>
      </header>

      {!loggedIn && (
        <p className="game-note">
          <Link to="/login">Log in</Link> to save your scores and join the leaderboard.
        </p>
      )}
      {error && <p className="error">{error}</p>}

      <Component best={best} submit={submit} />
      <Leaderboard board={board} format={format} me={user?.username} />
    </div>
  );
}
