const User = require('../models/User');
const Community = require('../models/Community');

// Makes typed text safe: a "." is searched as a dot, not as "any character".
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const search = async (req, res) => {
  const regex = new RegExp(escapeRegex(req.searchTerm), 'i'); // 'i' = ignore capitals

  // Both lookups are independent, so run them at the same time.
  const [users, communities] = await Promise.all([
    User.find({ username: regex })
      .select('username avatarUrl bio') // public fields only, never email or password
      .limit(10),
    Community.find({ name: regex })
      .select('name description memberCount') // never the creator's id
      .sort({ memberCount: -1 })              // bigger communities first
      .limit(10),
  ]);

  res.json({ users, communities });
};

module.exports = { search };