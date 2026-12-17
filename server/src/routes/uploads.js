const express = require("express");
const { getUploadSignature } = require("../controllers/uploadController");
const { protect } = require("../middleware/auth");

const router = express.Router();

// Only logged-in users may upload
router.post("/signature", protect, getUploadSignature);

module.exports = router;
