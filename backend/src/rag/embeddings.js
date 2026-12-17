async function embedTexts(texts) {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not configured');
  const model = process.env.EMBEDDING_MODEL || 'text-embedding-004';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${process.env.GEMINI_API_KEY}`;
  const embeddings = [];
  for (const text of texts) {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: { parts: [{ text }] } }) });
    if (!response.ok) throw new Error(`Embedding request failed: ${await response.text()}`);
    const data = await response.json();
    embeddings.push(data.embedding?.values || []);
  }
  return embeddings;
}

module.exports = { embedTexts };
