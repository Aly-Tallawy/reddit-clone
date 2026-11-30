const User = require('../models/User');
const Community = require('../models/Community');

// Makes typed text safe: a "." is searched as a dot, not as "any character".
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const LIMIT = 10;

// GET /api/search?q=text   (public: guests can search too)
// Returns { users: [...], communities: [...] }
const search = async (req, res) => {
  const regex = new RegExp(escapeRegex(req.searchTerm), 'i'); // 'i' = ignore capitals

  // Users and communities are independent, so ask the database for both at once.
  const [users, communityMatches] = await Promise.all([
    User.find({ username: regex })
      .select('username avatarUrl bio') // public fields only, never email or password
      .limit(LIMIT),

    // A community matches when the typed text is in its name OR its description.
    // Biggest communities first; we take a few extra so the name-match ranking
    // below still has something to choose from.
    Community.find({ $or: [{ name: regex }, { description: regex }] })
      .select('name description memberCount createdAt')
      .sort({ memberCount: -1, createdAt: -1 })
      .limit(LIMIT * 2),
  ]);

  // A match in the NAME is a better answer than a match in the description,
  // so those go first. Array.sort is stable: size order is kept inside each group.
  const communities = communityMatches
    .sort((a, b) => regex.test(b.name) - regex.test(a.name))
    .slice(0, LIMIT);

  res.json({ users, communities });
};

module.exports = { search };
