const test = require('node:test');
const assert = require('node:assert/strict');
const { detectIntent } = require('../backend/src/ai/orchestrator');

test('chat recognizes personal timetable questions phrased as availability, labs, or room lookups', () => {
  assert.equal(detectIntent('What is my next class?'), 'timetable');
  assert.equal(detectIntent('Am I free Thursday afternoon?'), 'timetable');
  assert.equal(detectIntent('When is my next lab?'), 'timetable');
  assert.equal(detectIntent('Where is my 2 PM class?'), 'timetable');
});

test('chat routes exam and deadline questions to the corresponding campus records', () => {
  assert.equal(detectIntent('When is my next exam?'), 'examination');
  assert.equal(detectIntent('What deadlines are coming up?'), 'deadlines');
});
