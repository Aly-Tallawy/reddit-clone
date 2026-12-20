const express = require('express');
const { search, suggest } = require('../controllers/searchController');
const { optionalAuth } = require('../middleware/auth');
const { validateSearch } = require('../middleware/validate');

const router = express.Router();
router.get('/suggest', validateSearch, suggest);          // public: fast header autocomplete
router.get('/', optionalAuth, validateSearch, search);    // public: guests can search too

module.exports = router;
