const express = require('express');
const rateLimit = require('express-rate-limit');
const { summarizePost } = require('../controllers/aiController');
const { protect } = require('../middleware/auth');

const router = express.Router();

const summaryLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  keyGenerator: (req) => String(req.user._id),
  message: { message: 'Too many summary requests, wait a minute' },
});

router.post('/summarize/:postId', protect, summaryLimiter, summarizePost);

module.exports = router;