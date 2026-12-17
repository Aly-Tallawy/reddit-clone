class AiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function config() {
  const { GEMINI_API_KEY, GEMINI_MODEL } = process.env;
  if (!GEMINI_API_KEY || !GEMINI_MODEL) throw new AiError(503, 'AI summary is not configured');
  return { key: GEMINI_API_KEY, model: encodeURIComponent(GEMINI_MODEL) };
}

const requestBody = (systemPrompt, text) =>
  JSON.stringify({
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text }] }],
    generationConfig: { temperature: 0.3 },
  });

const textOf = (data) => data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';

async function callGemini(path, systemPrompt, text, signal) {
  const { key, model } = config();
  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: requestBody(systemPrompt, text),
      signal,
    });
  } catch {
    throw new AiError(502, 'AI service did not respond, try again');
  }

  if (!res.ok) {
    console.error(`AI provider returned ${res.status}`);
    throw new AiError(res.status === 429 ? 429 : 502, 'AI service unavailable, try again');
  }
  return res;
}

async function generate(systemPrompt, text) {
  const res = await callGemini('generateContent', systemPrompt, text, AbortSignal.timeout(20000));
  const summary = textOf(await res.json()).trim();
  if (!summary) throw new AiError(502, 'AI returned an empty answer, try again');
  return summary;
}

// Calls onChunk with each piece of text as Gemini writes it, returns the full text.
async function generateStream(systemPrompt, text, onChunk, signal) {
  const res = await callGemini('streamGenerateContent?alt=sse', systemPrompt, text, signal);

  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';
  try {
    for await (const bytes of res.body) {
      buffer += decoder.decode(bytes, { stream: true });
      // Gemini sends "data: {json}" lines; the last line may still be incomplete
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const piece = textOf(JSON.parse(line.slice(5)));
        if (piece) {
          full += piece;
          onChunk(piece);
        }
      }
    }
  } catch {
    throw new AiError(502, 'AI stream was cut off, try again');
  }

  if (!full.trim()) throw new AiError(502, 'AI returned an empty answer, try again');
  return full.trim();
}

module.exports = { generate, generateStream, AiError };
