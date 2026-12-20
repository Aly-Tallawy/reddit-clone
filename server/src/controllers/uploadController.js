const { isConfigured } = require("../config/cloudinary");
const { UPLOAD_KINDS, signUpload } = require("../services/mediaService");

// POST /api/uploads/signature
// body: { kind: "post-image" | "post-video" | "avatar" | "banner" | "community-icon" | "community-banner" }
// The browser then sends the file straight to Cloudinary with this signature.
const getUploadSignature = (req, res) => {
  if (!isConfigured()) {
    return res
      .status(503)
      .json({
        message: "Uploads are not set up yet (missing Cloudinary settings)",
      });
  }
  const kind = req.body?.kind;
  if (!UPLOAD_KINDS[kind]) {
    return res
      .status(400)
      .json({
        message: `kind must be one of: ${Object.keys(UPLOAD_KINDS).join(", ")}`,
      });
  }
  res.json(signUpload(kind));
};

module.exports = { getUploadSignature };