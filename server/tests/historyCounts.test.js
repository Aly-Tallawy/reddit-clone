const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { ObjectId } = mongoose.Types;
const User = require("../src/models/User");
const Community = require("../src/models/Community");
const Post = require("../src/models/Post");
const PostAction = require("../src/models/PostAction");
const Comment = require("../src/models/Comment");
const { listPosts } = require("../src/controllers/postController");
const { listMine } = require("../src/services/profileService");

test("history matches the feed after comment changes and reloads", {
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
  await Post.collection.insertMany([postId, other].map(_id => ({ _id, author: user, community })));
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

  async function check(expected) {
    let feed;
    await listPosts({ query: { sort: "new" }, user: { _id: user } }, {
      json(data) { feed = data.posts; },
    });
    const { items } = await listMine("history", user, { skip: 0, limit: 5 });
    assert.deepEqual(items.map(p => p._id), [postId, other]);
    for (const posts of [feed, items]) {
      assert.equal(posts.find(p => p._id.equals(postId)).commentCount, expected);
      assert.equal(posts.find(p => p._id.equals(other)).commentCount, 0);
    }
  }

  await check(2);
  await Comment.create({ postId, parentCommentId: root, authorId: user, content: "reply" });
  await check(3);
  await Comment.updateOne({ _id: root }, { $set: { status: "deleted" } });
  await check(2);
  await check(2);
});
