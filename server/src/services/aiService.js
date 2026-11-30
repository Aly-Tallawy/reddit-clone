class AiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function generate(systemPrompt, text) {
  const { GEMINI_API_KEY, GEMINI_MODEL } = process.env;
  if (!GEMINI_API_KEY || !GEMINI_MODEL) throw new AiError(503, 'AI summary is not configured');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: { temperature: 0.3 },
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new AiError(502, 'AI service did not respond, try again');
  }

  if (!res.ok) {
    console.error(`AI provider returned ${res.status}`);
    throw new AiError(res.status === 429 ? 429 : 502, 'AI service unavailable, try again');
  }

  const data = await res.json();
  const summary = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
  if (!summary) throw new AiError(502, 'AI returned an empty answer, try again');
  return summary;
}

module.exports = { generate, AiError };