const express = require('express');
const { getProfile, updateProfile } = require('../controllers/userController');
const { protect } = require('../middleware/auth');

const router = express.Router();

// '/me' is declared BEFORE '/:username' so "me" is never treated as a username.
router.patch('/me', protect, updateProfile);
router.get('/:username', getProfile);

module.exports = router;