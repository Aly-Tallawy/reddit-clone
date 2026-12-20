const { AiError } = require("./aiService");

// RAG step 2: turn text into vectors (Gemini), and compare vectors (cosine).
//
// Gemini embedding API (same key as the AI summary feature):
//   POST .../models/<model>:batchEmbedContents
//   taskType tells Gemini whether the text is a stored document or a question,
//   which makes question-vs-document matching a little better.
const DIMENSIONS = 768;
const BATCH = 100; // Gemini accepts up to 100 texts per call
const MAX_CHARS = 6000; // longer texts are cut: the start carries most of the meaning

const modelName = () => process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001";

async function embedBatch(texts, taskType) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError(503, "AI is not configured");
  const model = modelName();

  let res;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          requests: texts.map((text) => ({
            model: `models/${model}`,
            content: { parts: [{ text: text.slice(0, MAX_CHARS) }] },
            taskType,
            outputDimensionality: DIMENSIONS,
          })),
        }),
        signal: AbortSignal.timeout(20000),
      },
    );
  } catch {
    throw new AiError(502, "AI service did not respond, try again");
  }
  if (!res.ok) {
    console.error(`Embedding provider returned ${res.status}`);
    throw new AiError(res.status === 429 ? 429 : 502, "AI service unavailable, try again");
  }
  const data = await res.json();
  const vectors = (data.embeddings || []).map((e) => e.values);
  if (vectors.length !== texts.length) throw new AiError(502, "AI returned a bad answer, try again");
  return vectors;
}

// Embeds any number of documents, BATCH at a time.
async function embedDocuments(texts) {
  const out = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    out.push(...(await embedBatch(texts.slice(i, i + BATCH), "RETRIEVAL_DOCUMENT")));
  }
  return out;
}

const embedQuery = async (text) => (await embedBatch([text], "RETRIEVAL_QUERY"))[0];

// cos(a, b) = (a · b) / (‖a‖ · ‖b‖)  -> 1 = same meaning, about 0 = unrelated
function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

module.exports = { embedDocuments, embedQuery, cosine, modelName };
