const test = require('node:test');
const assert = require('node:assert/strict');
const { embedTexts } = require('../backend/src/rag/embeddings');

test('embeds retrieval documents with the supported Gemini model and 768 normalized values', async () => {
  const previousFetch = global.fetch;
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.EMBEDDING_MODEL;
  const requestUrls = [];
  let requestBody;
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.EMBEDDING_MODEL = 'text-embedding-004';
  global.fetch = async (url, options) => {
    requestUrls.push(url);
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ embedding: { values: Array.from({ length: 768 }, (_, index) => index < 2 ? index + 3 : 0) } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const [embedding] = await embedTexts(['Test document'], 'RETRIEVAL_DOCUMENT');
    assert.match(requestUrls[0], /models\/gemini-embedding-001:embedContent$/);
    assert.equal(requestBody.taskType, 'RETRIEVAL_DOCUMENT');
    assert.equal(requestBody.output_dimensionality, 768);
    assert.equal(embedding.length, 768);
    assert.equal(embedding[0], 0.6);
    assert.equal(embedding[1], 0.8);
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.EMBEDDING_MODEL; else process.env.EMBEDDING_MODEL = previousModel;
  }
});
