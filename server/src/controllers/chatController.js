const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");
const { subscribe, publish, isOnline } = require("../services/chatHub");
const { handleDbError } = require("./authController");

const USER_FIELDS = "username displayName avatarUrl";
const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 50;
const MAX_MESSAGE_CHARS = 2000;
const MB = 1024 * 1024;

const UPLOAD_DIR = path.resolve(__dirname, "../../uploads/chat");
const SAFE_FILENAME_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|gif|webp|mp4|mov|webm|ogg|m4a|mp3|wav)$/i;

const MEDIA_TYPES = {
  "image/jpeg": { kind: "image", ext: ".jpg", maxBytes: 10 * MB, label: "📷 Photo" },
  "image/png": { kind: "image", ext: ".png", maxBytes: 10 * MB, label: "📷 Photo" },
  "image/gif": { kind: "image", ext: ".gif", maxBytes: 10 * MB, label: "📷 GIF" },
  "image/webp": { kind: "image", ext: ".webp", maxBytes: 10 * MB, label: "📷 Photo" },
  "video/mp4": { kind: "video", ext: ".mp4", maxBytes: 15 * MB, label: "🎬 Video" },
  "video/webm": { kind: "video", ext: ".webm", maxBytes: 15 * MB, label: "🎬 Video" },
  "video/quicktime": { kind: "video", ext: ".mov", maxBytes: 15 * MB, label: "🎬 Video" },
  "audio/webm": { kind: "audio", ext: ".webm", maxBytes: 10 * MB, label: "🎤 Voice message" },
  "audio/ogg": { kind: "audio", ext: ".ogg", maxBytes: 10 * MB, label: "🎤 Voice message" },
  "audio/mp4": { kind: "audio", ext: ".m4a", maxBytes: 10 * MB, label: "🎤 Voice message" },
  "audio/mpeg": { kind: "audio", ext: ".mp3", maxBytes: 10 * MB, label: "🎤 Voice message" },
  "audio/wav": { kind: "audio", ext: ".wav", maxBytes: 10 * MB, label: "🎤 Voice message" },
};

const readMap = (mapOrObj, key) => {
  if (!mapOrObj) return undefined;
  return typeof mapOrObj.get === "function" ? mapOrObj.get(key) : mapOrObj[key];
};

const isParticipant = (conv, userId) =>
  conv.participants.some((p) => String(p._id ?? p) === String(userId));

const formatConversation = (conv, myId) => {
  const myKey = String(myId);
  const other = conv.participants.find((p) => String(p._id ?? p) !== myKey);
  const otherKey = other ? String(other._id ?? other) : null;

  return {
    _id: conv._id,
    otherUser: other
      ? {
          _id: other._id,
          username: other.username,
          displayName: other.displayName || "",
          avatarUrl: other.avatarUrl || "",
          online: isOnline(other._id),
        }
      : null,
    lastMessageText: conv.lastMessageText || "",
    lastMessageSender: conv.lastMessageSender ? String(conv.lastMessageSender) : null,
    lastMessageAt: conv.lastMessageAt,
    unreadCount: Number(readMap(conv.unreadCounts, myKey) || 0),
    otherLastReadAt: otherKey ? readMap(conv.lastReadAt, otherKey) || null : null,
  };
};

// Saves message, updates conversation preview + unread counts, and pushes live SSE event.
const persistAndBroadcastMessage = async ({ conv, senderId, content, media, fallbackPreview }) => {
  const message = await Message.create({
    conversation: conv._id,
    sender: senderId,
    content,
    ...(media ? { media } : {}),
  });
  await message.populate("sender", USER_FIELDS);

  const myKey = String(senderId);
  const otherId = conv.participants.find((p) => String(p) !== myKey);
  const rawPreview = content || fallbackPreview || "";
  const preview = rawPreview.length > 120 ? `${rawPreview.slice(0, 117)}...` : rawPreview;
  const now = message.createdAt || new Date();

  const update = {
    $set: {
      lastMessageText: preview,
      lastMessageSender: senderId,
      lastMessageAt: now,
      [`unreadCounts.${myKey}`]: 0,
      [`lastReadAt.${myKey}`]: now,
    },
  };
  if (otherId) {
    update.$inc = { [`unreadCounts.${String(otherId)}`]: 1 };
  }
  await Conversation.updateOne({ _id: conv._id }, update);

  const payloadMessage = message.toJSON();
  publish(conv.participants, "message", {
    conversationId: String(conv._id),
    message: payloadMessage,
    lastMessageText: preview,
    lastMessageAt: now,
  });

  return payloadMessage;
};

// GET /api/chat/stream   (protected SSE stream for instant message & read updates)
const stream = (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  res.write(": connected\n\n");

  const unsubscribe = subscribe(req.user._id, res);
  const ping = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      // Closed socket cleaned up by close listener.
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(ping);
    unsubscribe();
  });
};

// GET /api/chat/unread   (protected)
const getUnread = async (req, res) => {
  try {
    const myKey = String(req.user._id);
    const convs = await Conversation.find({ participants: req.user._id })
      .select("unreadCounts")
      .lean();

    const unreadTotal = convs.reduce(
      (sum, c) => sum + Number(readMap(c.unreadCounts, myKey) || 0),
      0,
    );
    res.json({ unreadTotal });
  } catch (err) {
    handleDbError(err, res);
  }
};

// GET /api/chat/conversations   (protected)
const listConversations = async (req, res) => {
  try {
    const convs = await Conversation.find({ participants: req.user._id })
      .sort({ lastMessageAt: -1, _id: -1 })
      .populate("participants", USER_FIELDS)
      .lean();

    res.json({
      conversations: convs.map((c) => formatConversation(c, req.user._id)),
    });
  } catch (err) {
    handleDbError(err, res);
  }
};

// POST /api/chat/conversations   body: { username }
const startConversation = async (req, res) => {
  const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
  if (!username) {
    return res.status(400).json({ message: "Username is required" });
  }

  try {
    const target = await User.findOne({ username }).select(USER_FIELDS);
    if (!target) {
      return res.status(404).json({ message: "User not found" });
    }
    if (target._id.equals(req.user._id)) {
      return res.status(400).json({ message: "You cannot chat with yourself" });
    }

    const participantsKey = Conversation.makeKey(req.user._id, target._id);
    let conv;
    try {
      conv = await Conversation.findOneAndUpdate(
        { participantsKey },
        {
          $setOnInsert: {
            participants: [req.user._id, target._id],
            participantsKey,
            lastMessageAt: new Date(),
          },
        },
        { upsert: true, returnDocument: "after" },
      ).populate("participants", USER_FIELDS);
    } catch (err) {
      if (err.code !== 11000) throw err;
      conv = await Conversation.findOne({ participantsKey }).populate(
        "participants",
        USER_FIELDS,
      );
    }

    res.json({ conversation: formatConversation(conv, req.user._id) });
  } catch (err) {
    handleDbError(err, res);
  }
};

// GET /api/chat/conversations/:id/messages?before=<messageId>&limit=30
const getMessages = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid conversation id" });
  }

  const limit = Math.min(
    Math.max(parseInt(req.query.limit, 10) || DEFAULT_LIMIT, 1),
    MAX_LIMIT,
  );
  const before = req.query.before;
  if (before && !mongoose.isValidObjectId(before)) {
    return res.status(400).json({ message: "Invalid cursor id" });
  }

  try {
    const conv = await Conversation.findById(id).select("participants").lean();
    if (!conv) return res.status(404).json({ message: "Conversation not found" });
    if (!isParticipant(conv, req.user._id)) {
      return res.status(403).json({ message: "You do not have access to this conversation" });
    }

    const filter = { conversation: conv._id };
    if (before) filter._id = { $lt: new mongoose.Types.ObjectId(before) };

    const docs = await Message.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .populate("sender", USER_FIELDS)
      .lean();

    const hasMore = docs.length > limit;
    const messages = docs.slice(0, limit).reverse();

    res.json({ messages, hasMore });
  } catch (err) {
    handleDbError(err, res);
  }
};

// POST /api/chat/conversations/:id/messages   body: { content }
const sendMessage = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid conversation id" });
  }

  const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
  if (!content) {
    return res.status(400).json({ message: "Message cannot be empty" });
  }
  if (content.length > MAX_MESSAGE_CHARS) {
    return res
      .status(400)
      .json({ message: `Message can be at most ${MAX_MESSAGE_CHARS} characters` });
  }

  try {
    const conv = await Conversation.findById(id).select("participants");
    if (!conv) return res.status(404).json({ message: "Conversation not found" });
    if (!isParticipant(conv, req.user._id)) {
      return res.status(403).json({ message: "You do not have access to this conversation" });
    }

    const payloadMessage = await persistAndBroadcastMessage({
      conv,
      senderId: req.user._id,
      content,
    });

    res.status(201).json({ message: payloadMessage });
  } catch (err) {
    handleDbError(err, res);
  }
};

// POST /api/chat/conversations/:id/media   raw binary body (image / video / audio)
const sendMedia = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid conversation id" });
  }

  const mime = String(req.headers["content-type"] || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const rule = MEDIA_TYPES[mime];
  if (!rule) {
    return res.status(400).json({
      message: "Unsupported file type. Allowed: images, mp4/webm/mov videos, and voice audio",
    });
  }

  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ message: "File is empty" });
  }
  if (req.body.length > rule.maxBytes) {
    return res.status(400).json({
      message: `File is too large (max ${Math.round(rule.maxBytes / MB)} MB)`,
    });
  }

  let caption = "";
  if (typeof req.headers["x-caption"] === "string" && req.headers["x-caption"]) {
    try {
      caption = decodeURIComponent(req.headers["x-caption"]).trim();
    } catch {
      caption = "";
    }
    if (caption.length > MAX_MESSAGE_CHARS) {
      return res
        .status(400)
        .json({ message: `Caption can be at most ${MAX_MESSAGE_CHARS} characters` });
    }
  }

  const rawDuration = Number(req.headers["x-media-duration"]);
  const duration =
    Number.isFinite(rawDuration) && rawDuration > 0 && rawDuration <= 3600
      ? Math.round(rawDuration)
      : undefined;

  try {
    const conv = await Conversation.findById(id).select("participants");
    if (!conv) return res.status(404).json({ message: "Conversation not found" });
    if (!isParticipant(conv, req.user._id)) {
      return res.status(403).json({ message: "You do not have access to this conversation" });
    }

    await fs.promises.mkdir(UPLOAD_DIR, { recursive: true });
    const filename = `${crypto.randomUUID()}${rule.ext}`;
    const filePath = path.join(UPLOAD_DIR, filename);
    await fs.promises.writeFile(filePath, req.body);

    const payloadMessage = await persistAndBroadcastMessage({
      conv,
      senderId: req.user._id,
      content: caption,
      media: {
        kind: rule.kind,
        url: `/api/chat/media/${filename}`,
        mimeType: mime,
        size: req.body.length,
        ...(duration !== undefined ? { duration } : {}),
      },
      fallbackPreview: rule.label,
    });

    res.status(201).json({ message: payloadMessage });
  } catch (err) {
    handleDbError(err, res);
  }
};

// GET /api/chat/media/:filename   serves uploaded chat images, videos, and voice notes
const serveMedia = (req, res) => {
  const filename = path.basename(String(req.params.filename || ""));
  if (!SAFE_FILENAME_RE.test(filename)) {
    return res.status(400).json({ message: "Invalid media filename" });
  }

  const filePath = path.join(UPLOAD_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ message: "Media not found" });
  }

  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.sendFile(filePath);
};

// POST /api/chat/conversations/:id/read
const markRead = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid conversation id" });
  }

  try {
    const conv = await Conversation.findById(id).select("participants").lean();
    if (!conv) return res.status(404).json({ message: "Conversation not found" });
    if (!isParticipant(conv, req.user._id)) {
      return res.status(403).json({ message: "You do not have access to this conversation" });
    }

    const myKey = String(req.user._id);
    const readAt = new Date();
    await Conversation.updateOne(
      { _id: conv._id },
      {
        $set: {
          [`unreadCounts.${myKey}`]: 0,
          [`lastReadAt.${myKey}`]: readAt,
        },
      },
    );

    publish(conv.participants, "read", {
      conversationId: String(conv._id),
      userId: myKey,
      readAt,
    });

    res.json({ conversationId: String(conv._id), unreadCount: 0, readAt });
  } catch (err) {
    handleDbError(err, res);
  }
};

module.exports = {
  stream,
  getUnread,
  listConversations,
  startConversation,
  getMessages,
  sendMessage,
  sendMedia,
  serveMedia,
  markRead,
};
