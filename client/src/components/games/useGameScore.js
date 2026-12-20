import { useCallback, useEffect, useState } from "react";
import { api } from "../../api";
import { useAuth } from "../../context/AuthContext";

// Scores live in the database. This hook:
//  - loads the game's leaderboard (+ my own best and rank when logged in)
//  - submit(score): saves a finished round, then reloads the leaderboard.
//    Resolves to true when it was a new personal best.
// Guests can play, but nothing is saved (submit resolves to false).
export default function useGameScore(gameId) {
  const { user } = useAuth();
  const [board, setBoard] = useState({ top: [], mine: null });
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      api(`/games/${gameId}/leaderboard`)
        .then((data) => {
          setBoard(data);
          setError("");
        })
        .catch((err) => setError(err.message)),
    [gameId],
  );

  // reload when the game changes or the user logs in / out
  useEffect(() => {
    load();
  }, [load, user?._id]);

  const submit = useCallback(
    async (score) => {
      if (!user) return false;
      try {
        const { isRecord } = await api(`/games/${gameId}/score`, {
          method: "POST",
          body: { score },
        });
        await load();
        return isRecord;
      } catch (err) {
        setError(err.message);
        return false;
      }
    },
    [gameId, user, load],
  );

  return { best: board.mine?.best ?? null, board, error, submit, loggedIn: Boolean(user) };
}
