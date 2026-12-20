const GameScore = require("../models/GameScore");
const { handleDbError } = require("./authController");

// The games the server accepts, and what a believable score looks like.
// lowerIsBetter: fewer moves / fewer milliseconds wins.
// min/max reject impossible scores (e.g. 6 pairs need at least 6 moves,
// and nobody reacts in under 80 ms).
const GAMES = {
  "memory-match": { lowerIsBetter: true, min: 6, max: 500 },
  "higher-lower": { lowerIsBetter: false, min: 1, max: 1000 },
  "quick-click": { lowerIsBetter: true, min: 80, max: 5000 },
};

const LEADERBOARD_SIZE = 10;

// Checks :game against the list above. Sends 404 and returns null if unknown.
const findGame = (req, res) => {
  const rules = GAMES[req.params.game];
  if (!rules) res.status(404).json({ message: "Unknown game" });
  return rules;
};

// POST /api/games/:game/score   body: { score }   (protected)
// Keeps the user's BEST score only. $max / $min do the comparison inside
// MongoDB in one atomic step, so two scores sent at the same moment can
// never overwrite a better one.
const submitScore = async (req, res) => {
  const rules = findGame(req, res);
  if (!rules) return;

  const score = Number(req.body?.score);
  if (!Number.isInteger(score) || score < rules.min || score > rules.max) {
    return res
      .status(400)
      .json({ message: `Score must be a whole number from ${rules.min} to ${rules.max}` });
  }

  const key = { user: req.user._id, game: req.params.game };
  const keepBetter = rules.lowerIsBetter ? "$min" : "$max";
  // upsert: creates the row (from `key`) the first time this user plays.
  // returnDocument "before": the row as it was, so we can tell if this was a record.
  const save = () =>
    GameScore.findOneAndUpdate(
      key,
      { [keepBetter]: { best: score } },
      { upsert: true, returnDocument: "before" },
    );

  try {
    let before;
    try {
      before = await save();
    } catch (err) {
      // Two first-ever scores raced: the other request created the row a
      // moment earlier. Now the row exists, so one retry is a plain update.
      if (err.code !== 11000) throw err;
      before = await save();
    }
    const old = before?.best;
    const isRecord =
      old === undefined || (rules.lowerIsBetter ? score < old : score > old);

    res.json({ best: isRecord ? score : old, isRecord });
  } catch (err) {
    handleDbError(err, res);
  }
};

// GET /api/games/:game/leaderboard   (public; adds "mine" when logged in)
// -> { top: [{ rank, username, avatarUrl, best }], mine: { best, rank } | null }
const getLeaderboard = async (req, res) => {
  const rules = findGame(req, res);
  if (!rules) return;
  const { game } = req.params;
  const order = rules.lowerIsBetter ? 1 : -1;

  try {
    const rows = await GameScore.find({ game })
      .sort({ best: order, updatedAt: 1 }) // ties: whoever got there first
      .limit(LEADERBOARD_SIZE)
      .populate("user", "username avatarUrl")
      .lean();

    const top = rows
      .filter((r) => r.user) // skip rows of deleted accounts
      .map((r, i) => ({
        rank: i + 1,
        username: r.user.username,
        avatarUrl: r.user.avatarUrl,
        best: r.best,
      }));

    let mine = null;
    if (req.user) {
      const own = await GameScore.findOne({ game, user: req.user._id }).lean();
      if (own) {
        // rank = 1 + how many players have a strictly better score
        const better = await GameScore.countDocuments({
          game,
          best: rules.lowerIsBetter ? { $lt: own.best } : { $gt: own.best },
        });
        mine = { best: own.best, rank: better + 1 };
      }
    }

    res.json({ top, mine });
  } catch (err) {
    handleDbError(err, res);
  }
};

module.exports = { submitScore, getLeaderboard, GAMES };
