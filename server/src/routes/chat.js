const express = require("express");
const {
  stream,
  getUnread,
  listConversations,
  startConversation,
  getMessages,
  sendMessage,
  sendMedia,
  serveMedia,
  markRead,
} = require("../controllers/chatController");
const { protect } = require("../middleware/auth");

const router = express.Router();

const rawMediaBody = express.raw({
  type: ["image/*", "video/*", "audio/*"],
  limit: "15mb",
});

// Media files use unguessable UUID filenames and are rendered directly in <img>/<video>/<audio>
router.get("/media/:filename", serveMedia);

router.get("/stream", protect, stream);
router.get("/unread", protect, getUnread);
router.get("/conversations", protect, listConversations);
router.post("/conversations", protect, startConversation);
router.get("/conversations/:id/messages", protect, getMessages);
router.post("/conversations/:id/messages", protect, sendMessage);
router.post("/conversations/:id/media", protect, rawMediaBody, sendMedia);
router.post("/conversations/:id/read", protect, markRead);

module.exports = router;
