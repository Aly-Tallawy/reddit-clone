const { ask } = require("../services/ragService");

const MIN_LEN = 5;
const MAX_LEN = 300;

// RAG step 6: POST /api/ask   body: { question }   (protected)
// -> { answer, sources: [{ n, kind, postId, title, community, author, snippet, score }] }
// Errors from Gemini (no key, quota, timeout) are AiErrors carrying a status;
// Express 5 passes them to errorHandler, which answers with that status.
const askCommunity = async (req, res) => {
  const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
  if (question.length < MIN_LEN || question.length > MAX_LEN) {
    return res
      .status(400)
      .json({ message: `Ask a question of ${MIN_LEN} to ${MAX_LEN} characters` });
  }
  res.json(await ask(question));
};

module.exports = { askCommunity };
