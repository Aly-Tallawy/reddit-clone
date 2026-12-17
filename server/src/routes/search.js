const express = require('express');
const { search } = require('../controllers/searchController');
const { validateSearch } = require('../middleware/validate');

const router = express.Router();
router.get('/', validateSearch, search); // public: guests can search too

module.exports = router;
