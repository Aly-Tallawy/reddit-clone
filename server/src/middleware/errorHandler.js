// Any URL that no route matched.
const notFound = (req, res) => {
  res.status(404).json({ message: `Not found: ${req.method} ${req.originalUrl}` });
};

// Last-resort handler. Express recognises it by its 4 parameters.
const errorHandler = (err, req, res, next) => {
  // The client sent broken JSON (e.g. a trailing comma).
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON body' });
  }

  const status = err.status || 500;
  if (status >= 500) console.error(err);

  // Never leak internal error details on 500s.
  res.status(status).json({ message: status < 500 ? err.message : 'Server error' });
};

module.exports = { notFound, errorHandler };