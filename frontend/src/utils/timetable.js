export const DAYS = [
  { value: 1, label: 'Monday', short: 'Mon', ics: 'MO' },
  { value: 2, label: 'Tuesday', short: 'Tue', ics: 'TU' },
  { value: 3, label: 'Wednesday', short: 'Wed', ics: 'WE' },
  { value: 4, label: 'Thursday', short: 'Thu', ics: 'TH' },
  { value: 5, label: 'Friday', short: 'Fri', ics: 'FR' },
  { value: 6, label: 'Saturday', short: 'Sat', ics: 'SA' },
  { value: 0, label: 'Sunday', short: 'Sun', ics: 'SU' },
];

const TYPES = new Set(['lecture', 'lab', 'tutorial']);

export function timeInMinutes(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/.test(value)) return null;
  const [hours, minutes] = value.slice(0, 5).split(':').map(Number);
  return hours * 60 + minutes;
}

export function validateClass(input) {
  const details = input && typeof input === 'object' ? input : {};
  const subject = typeof details.subject === 'string' ? details.subject.trim() : '';
  const start = timeInMinutes(details.start_time);
  const end = timeInMinutes(details.end_time);
  const dayValue = details.day_of_week;
  const day = typeof dayValue === 'number' || (typeof dayValue === 'string' && dayValue.trim())
    ? Number(dayValue)
    : Number.NaN;
  const classType = details.class_type || 'lecture';
  const color = details.color || '#3b82f6';

  if (!subject || subject.length > 120) return { error: 'Subject is required and must be 120 characters or fewer' };
  if (!Number.isInteger(day) || day < 0 || day > 6) return { error: 'Choose a valid day of the week' };
  if (start === null || end === null || end <= start) return { error: 'Enter valid class times with the end after the start' };
  if (!TYPES.has(classType)) return { error: 'Choose lecture, lab, or tutorial as the class type' };
  if (!/^#[0-9a-f]{6}$/i.test(color)) return { error: 'Choose a valid class color' };
  const room = typeof details.room === 'string' ? details.room.trim() : '';
  const faculty = typeof details.faculty === 'string' ? details.faculty.trim() : '';
  const notes = typeof details.notes === 'string' ? details.notes.trim() : '';
  if (room.length > 100 || faculty.length > 120 || notes.length > 2000) return { error: 'Room, faculty, or notes are too long' };

  return {
    value: {
      subject,
      day_of_week: day,
      start_time: details.start_time.slice(0, 5),
      end_time: details.end_time.slice(0, 5),
      room,
      faculty,
      class_type: classType,
      color,
      notes,
    },
  };
}

export function findConflict(candidate, classes, ignoreId) {
  const start = timeInMinutes(candidate.start_time);
  const end = timeInMinutes(candidate.end_time);
  return classes.find((item) => {
    if (item.id === ignoreId || Number(item.day_of_week) !== Number(candidate.day_of_week)) return false;
    const otherStart = timeInMinutes(item.start_time);
    const otherEnd = timeInMinutes(item.end_time);
    return otherStart !== null && otherEnd !== null && start < otherEnd && otherStart < end;
  }) || null;
}

export function getNextClass(classes, now = new Date()) {
  const current = now instanceof Date ? now : new Date(now);
  for (let offset = 0; offset <= 7; offset += 1) {
    const date = new Date(current);
    date.setDate(current.getDate() + offset);
    const todaysClasses = classes
      .filter((item) => Number(item.day_of_week) === date.getDay())
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
    for (const item of todaysClasses) {
      const start = timeInMinutes(item.start_time);
      if (start === null) continue;
      const startAt = new Date(date);
      startAt.setHours(Math.floor(start / 60), start % 60, 0, 0);
      if (startAt > current) return { item, startAt };
    }
  }
  return null;
}

export function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') {
      field += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(field);
      field = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error('CSV contains an unclosed quoted field');
  if (field || row.length) {
    row.push(field);
    if (row.some((cell) => cell.trim())) rows.push(row);
  }
  if (!rows.length) return [];

  const headers = rows.shift().map((header, index) => `${index === 0 ? header.replace(/^\uFEFF/, '') : header}`.trim().toLowerCase());
  const required = ['subject', 'day_of_week', 'start_time', 'end_time'];
  if (required.some((header) => !headers.includes(header))) {
    throw new Error(`CSV needs these columns: ${required.join(', ')}`);
  }
  return rows.map((cells) => {
    const record = Object.fromEntries(headers.map((header, index) => [header, cells[index] || '']));
    const dayValue = record.day_of_week.trim().toLowerCase();
    const day = DAYS.find((entry) => entry.label.toLowerCase() === dayValue || entry.short.toLowerCase() === dayValue);
    return { ...record, day_of_week: day ? day.value : dayValue ? Number(dayValue) : Number.NaN };
  });
}

export function toCSV(classes) {
  const headers = ['subject', 'day_of_week', 'start_time', 'end_time', 'room', 'faculty', 'class_type', 'color', 'notes'];
  const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  return [headers.join(','), ...classes.map((item) => headers.map((header) => escape(item[header])).join(','))].join('\r\n');
}

export function toICS(classes, now = new Date()) {
  const escape = (value) => String(value || '').replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replaceAll(/\r?\n/g, '\\n');
  const events = classes.map((item) => {
    const day = DAYS.find((entry) => entry.value === Number(item.day_of_week));
    const startMinutes = timeInMinutes(item.start_time);
    const endMinutes = timeInMinutes(item.end_time);
    const startAt = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    startAt.setDate(startAt.getDate() + ((day.value - now.getDay() + 7) % 7));
    startAt.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
    if (startAt <= now) startAt.setDate(startAt.getDate() + 7);
    const endAt = new Date(startAt.getTime() + (endMinutes - startMinutes) * 60_000);
    const formatDate = (date) => `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}00`;
    return [
      'BEGIN:VEVENT',
      `UID:${escape(item.id || `${item.subject}-${item.day_of_week}-${item.start_time}`)}@campuspilot`,
      `SUMMARY:${escape(item.subject)}`,
      `DTSTART:${formatDate(startAt)}`,
      `DTEND:${formatDate(endAt)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${day.ics}`,
      `LOCATION:${escape(item.room)}`,
      `DESCRIPTION:${escape([item.faculty, item.notes].filter(Boolean).join(' - '))}`,
      'END:VEVENT',
    ].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CampusPilot AI//Timetable//EN', ...events, 'END:VCALENDAR'].join('\r\n');
}
