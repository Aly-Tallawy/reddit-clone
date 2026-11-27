const Community = require("../models/Community");
const Membership = require("../models/Membership");
const { handleDbError } = require("./authController");


// POST /api/communities   (login required)   body: { name, description }
const createCommunity = async (req, res) => {
  // req.body is the filled form the website sent.
  const { name, description = "" } = req.body || {};

  // 1. Check the form: only plain text is accepted.
  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ message: "Name is required" });
  }
  if (typeof description !== "string") {
    return res.status(400).json({ message: "Description must be text" });
  }
    // 2. Register the club. The model checks the name and description rules.
  let community;
  try {
    community = await Community.create({
      name,
      description,
      creator: req.user._id, // set by protect, never taken from the form
      memberCount: 1,        // the founder is the first member
    });
  } catch (err) {
    // 11000 = the database says this name already exists.
    if (err.code === 11000) {
      return res
        .status(409)
        .json({ message: `A community named r/${name.trim()} already exists` });
    }
    return handleDbError(err, res); // broken rules become a 400 message
  }

    // 3. Give the founder a moderator membership card.
  try {
    await Membership.create({
      user: req.user._id,
      community: community._id,
      role: "moderator",
    });
  } catch (err) {
    // Tear up the registration, so no club is left without a moderator.
    console.error(err);
    await community.deleteOne();
    return res.status(500).json({ message: "Server error" });
  }

  // 4. Hand back the new club. 201 means "created".
  res.status(201).json({ community });
};

module.exports = { createCommunity };