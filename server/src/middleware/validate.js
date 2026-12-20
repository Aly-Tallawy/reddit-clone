// Rejects a search with no text, or text that is too long.
const validateSearch = (req, res, next) => {
  const raw = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  if (!raw) {
    return res.status(400).json({ message: 'Search query is required' });
  }
  if (raw.length > 50) {
    return res.status(400).json({ message: 'Search query is too long' });
  }

  // Allow Reddit-style prefixes like "r/Cats_Club" or "u/Clever_Panda"
  const prefixMatch = raw.match(/^[ru]\/\s*(.+)$/i);
  req.searchTerm = prefixMatch ? prefixMatch[1] : raw; // pass the cleaned text to the next function
  next();             // "you may pass"
};

module.exports = { validateSearch };
