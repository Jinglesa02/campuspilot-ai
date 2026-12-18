const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { findScheduleConflict, validatePersonalClass } = require('../backend/src/timetable/validation');

const baseClass = {
  subject: 'Physics',
  day_of_week: 1,
  start_time: '09:00',
  end_time: '10:00',
  room: 'A101',
  faculty: 'Dr. Lee',
  class_type: 'lecture',
  color: '#3b82f6',
  notes: '',
};

test('personal timetable validation rejects invalid times and class days', () => {
  assert.match(validatePersonalClass({ ...baseClass, end_time: '09:00' }).error, /valid class times/);
  assert.match(validatePersonalClass({ ...baseClass, day_of_week: 7 }).error, /Day must/);
  assert.match(validatePersonalClass({ ...baseClass, day_of_week: '' }).error, /Day must/);
  assert.match(validatePersonalClass({ ...baseClass, start_time: '09:00oops' }).error, /valid class times/);
});

test('personal timetable conflict detection allows touching classes but rejects overlaps', () => {
  const existing = [{ ...baseClass, id: 'existing' }];
  assert.equal(findScheduleConflict({ ...baseClass, start_time: '10:00', end_time: '11:00' }, existing), null);
  assert.equal(findScheduleConflict({ ...baseClass, start_time: '09:59', end_time: '11:00' }, existing).id, 'existing');
  assert.equal(findScheduleConflict(baseClass, existing, 'existing'), null);
});

test('frontend timetable utilities validate, parse and calculate the next class', async () => {
  const { getNextClass, parseCSV, toCSV, toICS, validateClass } = await import('../frontend/src/utils/timetable.js');
  assert.equal(validateClass({ ...baseClass, end_time: '08:30' }).error !== undefined, true);
  assert.match(validateClass({ ...baseClass, day_of_week: '' }).error, /valid day/);
  assert.match(validateClass({ ...baseClass, start_time: '09:00oops' }).error, /valid class times/);
  const rows = parseCSV('subject,day_of_week,start_time,end_time,room\n"Data, Science",Monday,09:00,10:00,A101');
  assert.equal(rows[0].subject, 'Data, Science');
  assert.equal(rows[0].day_of_week, 1);
  assert.match(toCSV([{ ...baseClass, notes: 'Bring "lab" notes' }]), /""lab"" notes/);
  assert.match(toICS([{ ...baseClass, id: 'class-1' }], new Date(2026, 1, 2, 8)), /DTSTART:20260202T090000/);
  assert.match(toICS([{ ...baseClass, id: 'class-1' }], new Date(2026, 1, 2, 8)), /RRULE:FREQ=WEEKLY;BYDAY=MO/);

  const monday = new Date(2026, 1, 2, 8, 30);
  const next = getNextClass([{ ...baseClass, start_time: '09:00' }], monday);
  assert.equal(next.item.subject, 'Physics');
  assert.equal(next.startAt.getHours(), 9);
  assert.equal(getNextClass([{ ...baseClass, start_time: '09:00' }], monday.getTime()).startAt.getHours(), 9);
});

test('the CSE VI C base timetable loads without validation or conflict errors', async () => {
  const timetable = JSON.parse(fs.readFileSync('../frontend/public/data/timetable.json', 'utf8'));
  const { findConflict, validateClass } = await import('../frontend/src/utils/timetable.js');
  assert.equal(timetable.entries.length, 28);
  const selected = timetable.entries.filter((item) => item.branch === 'CSE' && item.year === 'VI' && item.section === 'C');
  assert.equal(selected.length, 28);
  assert.ok(selected.some((item) => item.subject === 'WT Lab' && item.day_of_week === 1 && item.start_time === '10:15' && item.end_time === '12:15'));
  assert.ok(selected.some((item) => item.subject === 'Professional Core Elective - IV' && item.day_of_week === 5 && item.start_time === '10:15'));
  assert.ok(selected.some((item) => item.subject === 'Add-on Programs' && item.day_of_week === 6 && item.start_time === '13:00' && item.end_time === '16:00'));

  const normalized = [];
  selected.forEach((item) => {
    const result = validateClass(item);
    assert.equal(result.error, undefined, result.error);
    assert.equal(findConflict(result.value, normalized), null);
    normalized.push(result.value);
  });
});
