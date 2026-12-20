const mongoose = require("mongoose");

// RAG step 1: where the "meaning fingerprints" live.
// One row per post or comment: the numbers (vector) Gemini produced for its text.
// Kept in its own collection so the Post and Comment models stay untouched.
const embeddingSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ["post", "comment"], required: true },
    source: { type: mongoose.Schema.Types.ObjectId, required: true }, // the post or comment id
    post: { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true }, // for links
    hash: { type: String, required: true }, // sha256 of the text: re-embed only when it changes
    model: { type: String, required: true }, // which embedding model made the vector
    vector: { type: [Number], required: true },
  },
  { timestamps: true },
);

embeddingSchema.index({ kind: 1, source: 1 }, { unique: true });

module.exports = mongoose.model("Embedding", embeddingSchema);
