const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  register, login, logout, me, forgotPassword, resetPassword,
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Max 5 reset requests per 15 minutes per IP (stops inbox spam and brute force).
const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: { message: 'Too many requests, please try again in 15 minutes' },
});

router.post('/register', register);
router.post('/login', login);
router.post('/logout', logout);
router.get('/me', protect, me);
router.post('/forgot-password', resetLimiter, forgotPassword);
router.post('/reset-password/:token', resetLimiter, resetPassword);

module.exports = router;