const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { ObjectId } = mongoose.Types;
const User = require("../src/models/User");
const Community = require("../src/models/Community");
const Post = require("../src/models/Post");
const PostAction = require("../src/models/PostAction");
const Comment = require("../src/models/Comment");
const { listPosts, getPost } = require("../src/controllers/postController");
const { castVote } = require("../src/services/voteService");
const { listMine } = require("../src/services/profileService");

test("history matches the feed and post after votes, comment changes and reloads", {
  skip: !process.env.TEST_MONGO_URI && "Set TEST_MONGO_URI to run MongoDB integration tests",
}, async (t) => {
  const dbName = "history_test_" + new ObjectId();
  await mongoose.connect(process.env.TEST_MONGO_URI, { dbName });
  t.after(async () => {
    try {
      await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });

  const user = new ObjectId();
  const postId = new ObjectId();
  const other = new ObjectId();
  const community = new ObjectId();
  await User.collection.insertOne({ _id: user, username: "reader" });
  await Community.collection.insertOne({ _id: community, name: "testing" });
  await Post.collection.insertMany([postId, other].map(_id => ({ _id, author: user, community, score: 0 })));
  await PostAction.collection.insertMany([postId, other].map((post, i) => ({
    user, post, type: "viewed", updatedAt: new Date(100 - i),
  })));
  const root = new ObjectId();
  await Comment.collection.insertMany([
    { _id: root, postId, status: "active" },
    { postId, isDeleted: false },
    { postId, isDeleted: true },
    { postId, status: "removed" },
  ]);

  async function check(score, commentCount) {
    let feed;
    await listPosts({ query: { sort: "new" }, user: { _id: user } }, {
      json(data) { feed = data.posts; },
    });
    const { items } = await listMine("history", user, { skip: 0, limit: 5 });
    let detail;
    await getPost({ params: { id: String(postId) }, user: { _id: user } }, {
      json(data) { detail = data.post; },
    });
    assert.deepEqual(items.map(p => p._id), [postId, other]);
    function checkPost(post) {
      assert.equal(post.score, score);
      assert.equal(post.commentCount, commentCount);
    }
    checkPost(detail);
    for (const posts of [feed, items]) {
      checkPost(posts.find(p => p._id.equals(postId)));
      const untouched = posts.find(p => p._id.equals(other));
      assert.equal(untouched.score, 0);
      assert.equal(untouched.commentCount, 0);
    }
  }

  await check(0, 2);
  await castVote(user, postId, 1);
  await check(1, 2);
  await Comment.create({ postId, parentCommentId: root, authorId: user, content: "reply" });
  await check(1, 3);
  await castVote(user, postId, -1);
  await check(-1, 3);
  await Comment.updateOne({ _id: root }, { $set: { status: "deleted" } });
  await check(-1, 2);
  await castVote(user, postId, 0);
  await check(0, 2);
  await check(0, 2);
});
