const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../backend/src/server');

test('CampusPilot API reports a healthy status', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
});

test('CampusPilot API rejects protected requests without authentication', async () => {
  const response = await request(app).get('/api/v1/chat/conversations');
  assert.equal(response.status, 401);
  assert.equal(response.body.error.code, 'UNAUTHENTICATED');
});
