const test = require('node:test');
const assert = require('node:assert/strict');
const { chunkText } = require('../backend/src/rag/documentParser');

test('document chunking splits long text into bounded, non-empty chunks', () => {
  const text = 'Campus regulations. '.repeat(300);
  const chunks = chunkText(text, 500, 50);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length > 0 && chunk.length <= 500));
});

test('document chunking returns no chunks for empty text', () => {
  assert.deepEqual(chunkText('   '), []);
});
