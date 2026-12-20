const crypto = require("crypto");
const Post = require("../models/Post");
const Comment = require("../models/Comment");
const Embedding = require("../models/Embedding");
const { embedDocuments, modelName } = require("./embeddingService");

// RAG step 3: keep the Embedding collection in sync with posts and comments.
//
// Instead of changing the post/comment controllers, sync() compares what exists
// now with what is already embedded and only does the difference:
//   new or edited text      -> embed it (the text hash changed)
//   removed/deleted content -> drop its embedding, so it can never be quoted
// It runs before each question (and can run on startup), so the index is
// always fresh. Only changed items cost an API call.
const MAX_PER_SYNC = 200; // cap the work (and cost) of one sync

const sha = (text) => crypto.createHash("sha256").update(text).digest("hex");

// The same visibility rules as the post and comment APIs (postController.js).
// Older documents were saved before "status" existed, so a MISSING status
// must count as visible, or that content never reaches the index.
const VISIBLE_POST = { status: { $nin: ["removed", "deleted"] } };
const ACTIVE_COMMENT = {
  $or: [{ status: "active" }, { status: null, isDeleted: { $ne: true } }],
};

// What the AI will read for each item.
const postText = (p) => `${p.title}\n\n${p.body || p.url || ""}`.trim();

async function loadSources() {
  const posts = await Post.find(VISIBLE_POST).select("title body url").lean();
  const postIds = new Set(posts.map((p) => String(p._id)));
  const comments = await Comment.find(ACTIVE_COMMENT).select("content postId").lean();

  const items = posts.map((p) => ({ kind: "post", source: p._id, post: p._id, text: postText(p) }));
  for (const c of comments) {
    // a comment under a removed post is hidden too
    if (!postIds.has(String(c.postId))) continue;
    items.push({ kind: "comment", source: c._id, post: c.postId, text: c.content });
  }
  return items.filter((it) => it.text);
}

async function runSync() {
  const model = modelName();
  const items = await loadSources();
  const existing = await Embedding.find().select("kind source hash model").lean();
  const known = new Map(existing.map((e) => [`${e.kind}:${e.source}`, e]));

  // 1) embed what is new or changed
  const todo = [];
  for (const it of items) {
    it.hash = sha(it.text);
    const old = known.get(`${it.kind}:${it.source}`);
    if (!old || old.hash !== it.hash || old.model !== model) todo.push(it);
  }
  const batch = todo.slice(0, MAX_PER_SYNC);
  if (batch.length) {
    const vectors = await embedDocuments(batch.map((it) => it.text));
    await Embedding.bulkWrite(
      batch.map((it, i) => ({
        updateOne: {
          filter: { kind: it.kind, source: it.source },
          update: { $set: { post: it.post, hash: it.hash, model, vector: vectors[i] } },
          upsert: true,
        },
      })),
    );
  }

  // 2) forget what is gone (deleted, removed by a moderator, or under a removed post)
  const alive = new Set(items.map((it) => `${it.kind}:${it.source}`));
  const gone = existing.filter((e) => !alive.has(`${e.kind}:${e.source}`)).map((e) => e._id);
  if (gone.length) await Embedding.deleteMany({ _id: { $in: gone } });

  return { embedded: batch.length, waiting: todo.length - batch.length, removed: gone.length };
}

// If several questions arrive together, they share one running sync.
let running = null;
function sync() {
  if (!running) running = runSync().finally(() => { running = null; });
  return running;
}

module.exports = { sync, VISIBLE_POST, ACTIVE_COMMENT };
