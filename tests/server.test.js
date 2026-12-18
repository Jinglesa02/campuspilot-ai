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

test('CampusPilot streaming chat also requires authentication', async () => {
  const response = await request(app).post('/api/v1/chat/stream').send({ message: 'What is my next class?' });
  assert.equal(response.status, 401);
  assert.equal(response.body.error.code, 'UNAUTHENTICATED');
});

test('Personal schedule and reminder APIs require authentication', async () => {
  const timetable = await request(app).get('/api/v1/timetable/personal');
  const reminders = await request(app).get('/api/v1/reminders');
  assert.equal(timetable.status, 401);
  assert.equal(reminders.status, 401);
});

test('Public campus knowledge responds with the maintained directory shape', async () => {
  const response = await request(app).get('/api/v1/public/campus-knowledge');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data, { events: [], faqs: [], departmentContacts: [] });
});
