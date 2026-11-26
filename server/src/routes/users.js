const express = require('express');
const router = express.Router();

// Temporary test route. Replaced in Step 8.
router.get('/ping', (req, res) => res.json({ message: 'users routes working' }));

module.exports = router;