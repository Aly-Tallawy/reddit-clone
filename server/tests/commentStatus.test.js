const test = require("node:test");
const assert = require("node:assert/strict");
const { Types: { ObjectId } } = require("mongoose");
const Comment = require("../src/models/Comment");
const CommentVote = require("../src/models/CommentVote");
const Post = require("../src/models/Post");
const { getComments, createComment, editComment, deleteComment } = require("../src/controllers/commentController");
const { castCommentVote } = require("../src/services/commentVoteService");

const postId = new ObjectId();
const authorId = new ObjectId();
const root = { _id: new ObjectId(), postId, authorId, content: "private text" };

async function request(handler, user = authorId, edits = {}) {
  const response = {
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };
  await handler({
    params: { postId: String(postId), commentId: String(root._id) },
    user: { _id: user },
    query: {},
    body: { content: "new text", parentCommentId: String(root._id), ...edits },
  }, response, (error) => { throw error; });
  return response;
}

test("removed posts reject new comments and replies", async (t) => {
  t.mock.method(Post, "findById", async () => ({ status: "removed" }));
  for (const parentCommentId of [null, String(root._id)]) {
    assert.equal((await request(createComment, authorId, { parentCommentId })).code, 403);
  }
});

test("removed posts reject both summary endpoints before cache lookup", async (t) => {
  const { summarizePost, streamSummary } = require("../src/controllers/aiController");
  t.mock.method(Post, "findById", () => ({
    select(fields) {
      assert.match(fields, /\bstatus\b/);
      return { lean: async () => ({ status: "removed", title: "x".repeat(60) }) };
    },
  }));
  for (const handler of [summarizePost, streamSummary]) {
    assert.equal((await request(handler)).code, 403);
  }
});

test("status defaults, validation, and legacy hydration", async () => {
  assert.equal(new Comment(root).status, "active");
  assert.equal(new Comment(root).editedAt, null);
  await assert.rejects(new Comment({ ...root, status: "hidden" }).validate(), /status/);
  assert.equal(Comment.hydrate({ ...root, isDeleted: false }).status, "active");
  const legacy = Comment.hydrate({ ...root, isDeleted: true });
  assert.equal(legacy.status, "deleted");
  assert.doesNotMatch(JSON.stringify(legacy), /private text|isDeleted/);
});

test("listing redacts hidden ancestors and preserves active nested replies", async (t) => {
  const child = new ObjectId();
  const leaf = new ObjectId();
  const rows = [
    { ...root, isDeleted: true },
    { ...root, _id: child, parentCommentId: root._id, status: "removed" },
    { ...root, _id: leaf, parentCommentId: child, content: "visible", isDeleted: false },
    { ...root, _id: new ObjectId(), status: "deleted" },
  ];
  t.mock.method(Comment, "find", () => ({
    populate() { return this; },
    lean: async () => rows,
  }));
  t.mock.method(CommentVote, "aggregate", async ([match]) => {
    assert.deepEqual(match.$match.comment.$in, [leaf]);
    return [];
  });
  const { body } = await request(getComments);
  assert.doesNotMatch(JSON.stringify(body), /private text|isDeleted/);
  assert.deepEqual(body.map(c => c.content), ["[deleted]", "[removed by moderator]", "visible", "[deleted]"]);
  assert.deepEqual(body.map(c => c.authorId), [null, null, authorId, null]);
  assert.equal(body[1].parentCommentId, root._id);
  assert.equal(body[2].parentCommentId, child);
  assert.ok(body.every(c => c.postId === postId));
});

test("legacy active comments remain editable unless removed during the edit", async (t) => {
  t.mock.method(Comment.collection, "findOne", async () => ({ ...root, isDeleted: false }));
  t.mock.method(Comment, "populate", async doc => doc);
  const edit = t.mock.method(Comment.collection, "findOneAndUpdate", async (filter, change) => {
    assert.deepEqual(filter, Comment.activeFilter(root._id));
    return { ...root, isDeleted: false, ...change.$set };
  });
  const { code, body } = await request(editComment);
  assert.equal(code, 200);
  assert.equal(body.status, "active");
  assert.equal(body.content, "new text");
  assert.ok(body.editedAt instanceof Date);
  assert.equal(JSON.parse(JSON.stringify(body)).editedAt, body.editedAt.toISOString());
  edit.mock.mockImplementation(async () => null);
  assert.equal((await request(editComment)).code, 409);
});

test("edits require text or a retained image", async (t) => {
  const image = { kind: "image", publicId: "reddit-clone/posts/test", url: "https://example.org/test.png" };
  const record = { ...root, image };
  t.mock.method(Comment.collection, "findOne", async () => record);
  t.mock.method(Comment, "populate", async doc => doc);
  t.mock.method(Comment.collection, "findOneAndUpdate", async (filter, change) => {
    if (!change.$set.content) assert.deepEqual(filter.image, { $ne: null });
    return { ...record, ...change.$set };
  });
  const edit = edits => request(editComment, authorId, edits);
  assert.equal((await edit({ content: " ", removeImage: true })).code, 400);
  assert.equal((await edit({ content: "" })).body.image.url, image.url);
  const detached = await edit({ content: root.content, removeImage: true });
  assert.equal(detached.body.image, null);
  assert.ok(detached.body.editedAt instanceof Date);
  record.image = null;
  assert.equal((await edit({ content: " " })).code, 400);
});

test("only the author can soft-delete, and only while active", async (t) => {
  t.mock.method(Comment.collection, "findOne", async () => ({ ...root, isDeleted: false }));
  const update = t.mock.method(Comment.collection, "updateOne", async (filter, change) => {
    assert.deepEqual(filter, Comment.activeFilter(root._id));
    assert.equal(change.$set.status, "deleted");
    assert.equal(change.$set.content, "[deleted]");
    assert.ok(!("postId" in change.$set || "parentCommentId" in change.$set));
    return { matchedCount: 1 };
  });
  assert.equal((await request(deleteComment, new ObjectId())).code, 403);
  assert.equal((await request(deleteComment)).code, 200);
  assert.equal(update.mock.callCount(), 1);
  update.mock.mockImplementation(async () => ({ matchedCount: 0 }));
  assert.equal((await request(deleteComment)).code, 409);
});

for (const state of [{ status: "removed" }, { status: "deleted" }, { isDeleted: true }]) {
  test(`hidden comment blocks actions: ${JSON.stringify(state)}`, async (t) => {
    t.mock.method(Post, "findById", async () => ({ _id: postId }));
    t.mock.method(Comment.collection, "findOne", async (filter) => {
      if (filter.$or) {
        assert.deepEqual(filter.$or, [{ status: "active" }, { status: null, isDeleted: { $ne: true } }]);
        return null;
      }
      return { ...root, ...state };
    });
    assert.equal((await request(createComment)).code, 400);
    assert.equal((await request(editComment)).code, 400);
    assert.equal((await request(deleteComment)).code, state.status === "removed" ? 400 : 200);
    await assert.rejects(castCommentVote(authorId, root._id, 1), { status: 404 });
  });
}

test("image-only comments validate and hidden images are redacted", async () => {
  const image = { kind: "image", publicId: "reddit-clone/posts/test", url: "https://example.org/test.png" };
  await assert.rejects(new Comment({ ...root, content: " " }).validate(), /content/);
  const comment = new Comment({ ...root, content: "", image });
  await comment.validate();
  assert.equal(comment.toJSON().image.url, image.url);
  for (const status of ["removed", "deleted"]) {
    comment.status = status;
    assert.equal(comment.toJSON().image, undefined);
    assert.equal(Comment.publicComment({ ...root, image, status }).image, undefined);
  }
});

test("creation rejects empty comments, external images, videos and arrays", async () => {
  for (const image of [undefined, { kind: "image", url: "https://example.org/x.png",
    publicId: "reddit-clone/posts/x" }, { kind: "video" }, []]) {
    const response = {
      status(code) { this.code = code; return this; },
      json() {},
    };
    await createComment({
      params: { postId: String(postId) }, user: { _id: authorId },
      body: { content: image ? "caption" : " ", image },
    }, response, error => { throw error; });
    assert.equal(response.code, 400);
  }
});
