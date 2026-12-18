const CLASS_TYPES = new Set(['lecture', 'lab', 'tutorial']);

function timeInMinutes(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/.test(value)) return null;
  const [hours, minutes] = value.slice(0, 5).split(':').map(Number);
  return hours * 60 + minutes;
}

function validatePersonalClass(input) {
  if (!input || typeof input !== 'object') return { error: 'Class details are required' };
  const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
  const start = timeInMinutes(input.start_time);
  const end = timeInMinutes(input.end_time);
  const dayValue = input.day_of_week;
  const day = typeof dayValue === 'number' || (typeof dayValue === 'string' && dayValue.trim())
    ? Number(dayValue)
    : Number.NaN;
  const classType = input.class_type || 'lecture';
  const color = input.color || '#3b82f6';

  if (!subject || subject.length > 120) return { error: 'Subject is required and must be 120 characters or fewer' };
  if (!Number.isInteger(day) || day < 0 || day > 6) return { error: 'Day must be between Sunday (0) and Saturday (6)' };
  if (start === null || end === null || end <= start) return { error: 'Enter valid class times with the end after the start' };
  if (!CLASS_TYPES.has(classType)) return { error: 'Class type must be lecture, lab, or tutorial' };
  if (!/^#[0-9a-f]{6}$/i.test(color)) return { error: 'Choose a valid six-digit hex color' };

  const room = typeof input.room === 'string' ? input.room.trim() : '';
  const faculty = typeof input.faculty === 'string' ? input.faculty.trim() : '';
  const notes = typeof input.notes === 'string' ? input.notes.trim() : '';
  if (room.length > 100 || faculty.length > 120 || notes.length > 2000) {
    return { error: 'Room, faculty, or notes exceed the allowed length' };
  }

  return {
    value: {
      subject,
      day_of_week: day,
      start_time: input.start_time.slice(0, 5),
      end_time: input.end_time.slice(0, 5),
      room,
      faculty,
      class_type: classType,
      color,
      notes,
    },
  };
}

function findScheduleConflict(candidate, classes, ignoreId) {
  const start = timeInMinutes(candidate.start_time);
  const end = timeInMinutes(candidate.end_time);
  return classes.find((item) => {
    if (item.id === ignoreId || Number(item.day_of_week) !== Number(candidate.day_of_week)) return false;
    const otherStart = timeInMinutes(item.start_time);
    const otherEnd = timeInMinutes(item.end_time);
    return otherStart !== null && otherEnd !== null && start < otherEnd && otherStart < end;
  }) || null;
}

module.exports = { findScheduleConflict, timeInMinutes, validatePersonalClass };
