const User = require('../models/User');
// TODO: add `const Community = require('../models/Community');` once Member 2 pushes it

// Makes typed text safe: a "." is searched as a dot, not as "any character".
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const search = async (req, res) => {
  const regex = new RegExp(escapeRegex(req.searchTerm), 'i'); // 'i' = ignore capitals

  const users = await User.find({ username: regex })
    .select('username avatarUrl bio') // public fields only, never email or password
    .limit(10);

  res.json({ users, communities: [] }); // communities get filled in later
};

module.exports = { search };