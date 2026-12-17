const test = require('node:test');
const assert = require('node:assert/strict');
const { generateGeminiResponse } = require('../backend/src/ai/gemini');

test('Gemini request retries a temporary 503 response', async () => {
  const previousFetch = global.fetch;
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  let calls = 0;
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'test-model';
  global.fetch = async () => {
    calls += 1;
    if (calls === 1) return new Response('temporarily unavailable', { status: 503 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'API stands for Application Programming Interface.' }] } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const answer = await generateGeminiResponse({ prompt: 'What is an API?', systemPrompt: 'Answer briefly.' });
    assert.equal(calls, 2);
    assert.match(answer, /Application Programming Interface/);
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = previousModel;
  }
});
