// Rejects a search with no text, or text that is too long.
const validateSearch = (req, res, next) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  if (!q) {
    return res.status(400).json({ message: 'Search query is required' });
  }
  if (q.length > 50) {
    return res.status(400).json({ message: 'Search query is too long' });
  }

  req.searchTerm = q; // pass the cleaned text to the next function
  next();             // "you may pass"
};

module.exports = { validateSearch };
