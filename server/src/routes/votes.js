const express = require('express');
const { vote, removeVote } = require('../controllers/voteController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.post('/:postId', protect, vote);
router.delete('/:postId', protect, removeVote);

module.exports = router;