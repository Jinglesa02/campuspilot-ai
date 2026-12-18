const test = require('node:test');
const assert = require('node:assert/strict');
const { generateGeminiResponse, streamGeminiResponse } = require('../backend/src/ai/gemini');

function restoreEnvironment(previous) {
  global.fetch = previous.fetch;
  for (const key of ['GEMINI_API_KEY', 'GEMINI_MODEL']) {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  }
}

test('Gemini request retries a temporary 503 response', async () => {
  const previous = { fetch: global.fetch, GEMINI_API_KEY: process.env.GEMINI_API_KEY, GEMINI_MODEL: process.env.GEMINI_MODEL };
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
    restoreEnvironment(previous);
  }
});

test('Gemini streaming response forwards text chunks and returns the complete answer', async () => {
  const previous = { fetch: global.fetch, GEMINI_API_KEY: process.env.GEMINI_API_KEY, GEMINI_MODEL: process.env.GEMINI_MODEL };
  const chunks = [];
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'test-model';
  global.fetch = async (url) => {
    assert.match(url, /streamGenerateContent\?alt=sse/);
    return new Response([
      `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Good ' }] } }] })}\n\n`,
      `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'morning.' }] } }] })}\n\n`,
    ].join(''), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };

  try {
    const answer = await streamGeminiResponse({
      prompt: 'Say hello',
      systemPrompt: 'Be brief.',
      onToken: (chunk) => chunks.push(chunk),
    });
    assert.equal(answer, 'Good morning.');
    assert.deepEqual(chunks, ['Good ', 'morning.']);
  } finally {
    restoreEnvironment(previous);
  }
});
