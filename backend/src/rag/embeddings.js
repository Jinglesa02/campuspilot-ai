const EMBEDDING_DIMENSIONS = 768;

async function embedTexts(texts, taskType = 'RETRIEVAL_QUERY') {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not configured');
  const configuredModel = process.env.EMBEDDING_MODEL;
  const model = configuredModel === 'text-embedding-004'
    ? 'gemini-embedding-001'
    : configuredModel || 'gemini-embedding-001';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent`;
  const embeddings = [];
  for (const text of texts) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        content: { parts: [{ text }] },
        taskType,
        output_dimensionality: EMBEDDING_DIMENSIONS,
      }),
    });
    if (!response.ok) throw new Error(`Embedding request failed: ${await response.text()}`);
    const data = await response.json();
    const values = data.embedding?.values;
    if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS || !values.every(Number.isFinite)) {
      throw new Error(`Embedding response must contain ${EMBEDDING_DIMENSIONS} finite values`);
    }
    const magnitude = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
    if (!magnitude) throw new Error('Embedding response contains a zero vector');
    embeddings.push(values.map((value) => value / magnitude));
  }
  return embeddings;
}

module.exports = { embedTexts };
