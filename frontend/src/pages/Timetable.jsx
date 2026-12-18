import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Clock3, Copy, Download, FileDown, FileUp, MapPin, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { DAYS, findConflict, getNextClass, parseCSV, timeInMinutes, toCSV, toICS, validateClass } from '../utils/timetable';

const STORAGE_KEY = 'campuspilot-personal-timetable-v1';
const INITIAL_TIMESTAMP = Date.now();
const INITIAL_DAY = new Date(INITIAL_TIMESTAMP).getDay();
const EMPTY_CLASS = {
  subject: '',
  day_of_week: INITIAL_DAY,
  start_time: '09:00',
  end_time: '10:00',
  room: '',
  faculty: '',
  class_type: 'lecture',
  color: '#3b82f6',
  notes: '',
};
const DAYS_BY_VALUE = new Map(DAYS.map((day) => [day.value, day]));

function formatTime(value) {
  const minutes = timeInMinutes(value);
  if (minutes === null) return value;
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

function minutesToInput(value) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, value));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

function formatCountdown(milliseconds) {
  const minutes = Math.max(0, Math.ceil(milliseconds / 60_000));
  if (minutes < 1) return 'now';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainingMinutes = minutes % 60;
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${remainingMinutes}m`;
  return `${remainingMinutes}m`;
}

function createId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function downloadFile(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function normalizeImportedClass(row) {
  const dayText = String(row.day_of_week ?? row.day ?? '').trim().toLowerCase();
  const day = DAYS.find((entry) => entry.label.toLowerCase() === dayText || entry.short.toLowerCase() === dayText);
  return {
    subject: row.subject,
    day_of_week: day ? day.value : dayText ? Number(dayText) : Number.NaN,
    start_time: row.start_time,
    end_time: row.end_time,
    room: row.room ?? row.room_number ?? '',
    faculty: row.faculty ?? '',
    class_type: row.class_type ?? row.type ?? 'lecture',
    color: row.color ?? '#3b82f6',
    notes: row.notes ?? '',
  };
}

function ClassCard({ item, onEdit, onDuplicate, onDelete }) {
  return (
    <article className="flex min-w-0 gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="w-[76px] shrink-0 text-xs font-semibold text-slate-700">
        {formatTime(item.start_time)}
        <span className="mt-1 block font-normal text-slate-500">{formatTime(item.end_time)}</span>
      </div>
      <div className="w-1 shrink-0 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-sm font-semibold text-slate-900">{item.subject}</h3>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium capitalize text-slate-700">{item.class_type}</span>
        </div>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
          {item.room && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{item.room}</span>}
          {item.faculty && <span>{item.faculty}</span>}
        </p>
        {item.notes && <p className="mt-1 break-words text-xs text-slate-600">{item.notes}</p>}
      </div>
      <div className="flex shrink-0 items-start gap-1 print:hidden">
        <button type="button" aria-label={`Edit ${item.subject}`} onClick={() => onEdit(item)} className="rounded-lg p-2 text-slate-600 hover:bg-blue-50 hover:text-blue-700"><Pencil className="h-4 w-4" /></button>
        <button type="button" aria-label={`Duplicate ${item.subject}`} onClick={() => onDuplicate(item)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><Copy className="h-4 w-4" /></button>
        <button type="button" aria-label={`Delete ${item.subject}`} onClick={() => onDelete(item)} className="rounded-lg p-2 text-slate-600 hover:bg-red-50 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>
      </div>
    </article>
  );
}

function WeeklyGrid({ classes, onSlotClick, onEdit }) {
  const firstHour = Math.min(7, ...classes.map((item) => Math.floor(timeInMinutes(item.start_time) / 60)));
  const lastHour = Math.max(19, ...classes.map((item) => Math.ceil(timeInMinutes(item.end_time) / 60)));
  const slotCount = Math.max(2, (lastHour - firstHour) * 2);
  const sortedDays = DAYS;

  return (
    <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white md:block">
      <div className="grid min-w-[900px]" style={{ gridTemplateColumns: '72px repeat(7, minmax(112px, 1fr))', gridTemplateRows: `48px repeat(${slotCount}, 34px)` }}>
        <div className="sticky left-0 z-10 border-b border-r border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-600">Time</div>
        {sortedDays.map((day, index) => (
          <div key={day.value} className="border-b border-slate-200 bg-slate-50 p-3 text-center text-xs font-semibold text-slate-700" style={{ gridColumn: index + 2, gridRow: 1 }}>{day.label}</div>
        ))}
        {Array.from({ length: slotCount }, (_value, slot) => (
          <div key={`time-${slot}`} className={`sticky left-0 z-10 border-r border-slate-100 bg-white pr-2 text-right text-[10px] text-slate-500 ${slot % 2 === 0 ? 'border-t border-slate-200 pt-1' : ''}`} style={{ gridColumn: 1, gridRow: slot + 2 }}>
            {slot % 2 === 0 ? `${String(firstHour + slot / 2).padStart(2, '0')}:00` : ''}
          </div>
        ))}
        {sortedDays.map((day, index) => (
          <div key={`day-bg-${day.value}`} className="border-r border-slate-100" style={{ gridColumn: index + 2, gridRow: `2 / span ${slotCount}` }} />
        ))}
        {sortedDays.flatMap((day, dayIndex) => Array.from({ length: slotCount }, (_value, slot) => {
          const time = minutesToInput(firstHour * 60 + slot * 30);
          return <button key={`slot-${day.value}-${slot}`} type="button" aria-label={`Add a class on ${day.label} at ${time}`} onClick={() => onSlotClick(day.value, time)} className={`z-0 border-b border-transparent hover:bg-blue-50 focus-visible:bg-blue-50 ${slot % 2 === 0 ? 'border-t border-slate-100' : ''}`} style={{ gridColumn: dayIndex + 2, gridRow: slot + 2 }} />;
        }))}
        {classes.map((item) => {
          const start = timeInMinutes(item.start_time);
          const end = timeInMinutes(item.end_time);
          const startSlot = Math.max(0, Math.floor((start - firstHour * 60) / 30));
          const endSlot = Math.min(slotCount, Math.ceil((end - firstHour * 60) / 30));
          const dayIndex = sortedDays.findIndex((day) => day.value === Number(item.day_of_week));
          if (dayIndex < 0 || endSlot <= startSlot) return null;
          return (
            <button key={item.id} type="button" onClick={() => onEdit(item)} aria-label={`Edit ${item.subject} on ${DAYS_BY_VALUE.get(Number(item.day_of_week))?.label}`} className="z-[1] m-1 overflow-hidden rounded-lg border-l-4 px-2 py-1 text-left text-[11px] leading-4 text-slate-900 hover:brightness-95" style={{ gridColumn: dayIndex + 2, gridRow: `${startSlot + 2} / span ${endSlot - startSlot}`, borderLeftColor: item.color, backgroundColor: `${item.color}20` }} title={`${item.subject} ${formatTime(item.start_time)}-${formatTime(item.end_time)}`}>
              <strong className="block truncate">{item.subject}</strong>
              <span className="block truncate">{formatTime(item.start_time)} · {item.room || item.class_type}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function Timetable() {
  const { session } = useAuth();
  const userId = session?.user?.id || 'guest';
  const [items, setItems] = useState([]);
  const [loadedFor, setLoadedFor] = useState('__unloaded__');
  const loading = loadedFor !== userId;
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState('week');
  const [selectedDay, setSelectedDay] = useState(INITIAL_DAY);
  const [today, setToday] = useState(INITIAL_DAY);
  const [now, setNow] = useState(INITIAL_TIMESTAMP);
  const [editing, setEditing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_CLASS);
  const [officialEntries, setOfficialEntries] = useState([]);
  const [officialError, setOfficialError] = useState('');
  const [branch, setBranch] = useState('');
  const [year, setYear] = useState('');
  const [section, setSection] = useState('');
  const importRef = useRef(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      setToday(new Date(current).getDay());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadSchedule() {
      setError('');
      try {
        let schedule;
        if (session?.user?.id) {
          schedule = await api('/timetable/personal');
        } else {
          const stored = window.localStorage.getItem(STORAGE_KEY);
          schedule = stored ? JSON.parse(stored) : [];
          if (!Array.isArray(schedule)) throw new Error('Saved timetable data is invalid. Export it before clearing browser storage.');
        }
        if (active) setItems(schedule);
      } catch (loadError) {
        if (active) setError(`Could not load your timetable: ${loadError.message}. If this is a new deployment, apply the database schema and RLS policy updates.`);
      } finally {
        if (active) setLoadedFor(userId);
      }
    }
    loadSchedule();
    return () => { active = false; };
  }, [session?.user?.id, userId]);

  useEffect(() => {
    let active = true;
    fetch('/data/timetable.json')
      .then((response) => {
        if (!response.ok) throw new Error(`Request failed (${response.status})`);
        return response.json();
      })
      .then((data) => {
        const entries = Array.isArray(data) ? data : data && Array.isArray(data.entries) ? data.entries : null;
        if (!entries) throw new Error('Expected a class list or an entries array.');
        if (active) setOfficialEntries(entries);
      })
      .catch((loadError) => {
        if (active) setOfficialError(`Official timetable data could not be loaded: ${loadError.message}`);
      });
    return () => { active = false; };
  }, []);

  const days = useMemo(() => DAYS, []);
  const todayClasses = useMemo(
    () => items.filter((item) => Number(item.day_of_week) === today).sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [items, today],
  );
  const dayClasses = useMemo(
    () => items.filter((item) => Number(item.day_of_week) === selectedDay).sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [items, selectedDay],
  );
  const nextClass = getNextClass(items, now);
  const branches = [...new Set(officialEntries.map((item) => item.branch).filter(Boolean))].sort();
  const years = [...new Set(officialEntries.filter((item) => !branch || item.branch === branch).map((item) => item.year).filter(Boolean))].sort();
  const sections = [...new Set(officialEntries.filter((item) => (!branch || item.branch === branch) && (!year || String(item.year) === String(year))).map((item) => item.section).filter(Boolean))].sort();
  const selectedOfficial = officialEntries.filter((item) => item.branch === branch && String(item.year) === String(year) && String(item.section) === section);

  async function saveSchedule(next) {
    if (session?.user?.id) {
      setItems(next);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setItems(next);
  }

  function openNew() {
    setEditing(null);
    setForm({ ...EMPTY_CLASS, day_of_week: selectedDay });
    setFormOpen(true);
    setError('');
  }

  function openEdit(item) {
    setEditing(item);
    setForm({ ...EMPTY_CLASS, ...item, start_time: item.start_time.slice(0, 5), end_time: item.end_time.slice(0, 5) });
    setFormOpen(true);
    setError('');
  }

  function openSlot(day, time) {
    const startMinutes = timeInMinutes(time) ?? 9 * 60;
    setEditing(null);
    setForm({ ...EMPTY_CLASS, day_of_week: day, start_time: time, end_time: minutesToInput(startMinutes + 60) });
    setFormOpen(true);
    setError('');
  }

  async function submitClass(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    const validated = validateClass(form);
    if (validated.error) {
      setError(validated.error);
      return;
    }
    const conflict = findConflict(validated.value, items, editing?.id);
    if (conflict) {
      setError(`Overlaps with ${conflict.subject} (${formatTime(conflict.start_time)}-${formatTime(conflict.end_time)}).`);
      return;
    }
    setBusy(true);
    try {
      if (session?.user?.id) {
        const saved = await api(editing ? `/timetable/personal/${editing.id}` : '/timetable/personal', {
          method: editing ? 'PUT' : 'POST',
          body: JSON.stringify(validated.value),
        });
        const next = editing ? items.map((item) => item.id === editing.id ? saved : item) : [...items, saved];
        setItems(next);
      } else {
        const saved = { ...validated.value, id: editing?.id || createId() };
        const next = editing ? items.map((item) => item.id === editing.id ? saved : item) : [...items, saved];
        await saveSchedule(next);
      }
      setEditing(null);
      setFormOpen(false);
      setNotice(editing ? 'Class updated.' : 'Class added.');
    } catch (saveError) {
      setError(`Could not save this class: ${saveError.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function deleteClass(item) {
    if (!window.confirm(`Delete ${item.subject}?`)) return;
    setError('');
    try {
      if (session?.user?.id) await api(`/timetable/personal/${item.id}`, { method: 'DELETE' });
      await saveSchedule(items.filter((entry) => entry.id !== item.id));
      setNotice(`${item.subject} deleted.`);
    } catch (deleteError) {
      setError(`Could not delete this class: ${deleteError.message}`);
    }
  }

  function duplicateClass(item) {
    setEditing(null);
    setForm({ ...EMPTY_CLASS, ...item, id: undefined, subject: `${item.subject} copy` });
    setFormOpen(true);
    setError('');
  }

  async function importRows(rows, label) {
    if (!rows.length) throw new Error('No classes were found in this file.');
    const normalized = rows.map((row, index) => {
      const validated = validateClass(normalizeImportedClass(row));
      if (validated.error) throw new Error(`Row ${index + 1}: ${validated.error}`);
      return validated.value;
    });
    const combined = [...items];
    normalized.forEach((item, index) => {
      const conflict = findConflict(item, combined);
      if (conflict) throw new Error(`${label} row ${index + 1} overlaps with ${conflict.subject}.`);
      combined.push(item);
    });
    setBusy(true);
    setError('');
    try {
      if (session?.user?.id) {
        const imported = await api('/timetable/personal/import', { method: 'POST', body: JSON.stringify({ entries: normalized }) });
        setItems([...items, ...imported]);
      } else {
        const imported = normalized.map((item) => ({ ...item, id: createId() }));
        await saveSchedule([...items, ...imported]);
      }
      setNotice(`${normalized.length} class${normalized.length === 1 ? '' : 'es'} imported.`);
    } catch (importError) {
      setError(`Import failed: ${importError.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleFileImport(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('Timetable files must be 2 MB or smaller.');
      const text = await file.text();
      const rows = file.name.toLowerCase().endsWith('.json')
        ? (() => {
          const parsed = JSON.parse(text);
          const entries = Array.isArray(parsed) ? parsed : parsed.entries;
          if (!Array.isArray(entries)) throw new Error('JSON must be an array of classes or an object with an entries array.');
          return entries;
        })()
        : parseCSV(text);
      await importRows(rows, file.name);
    } catch (importError) {
      setError(`Import failed: ${importError.message}`);
    }
  }

  async function importOfficial(replace = false) {
    if (!selectedOfficial.length) return;
    const normalized = selectedOfficial.map((item) => normalizeImportedClass(item));
    if (replace && !window.confirm(`Replace your entire personal timetable with ${branch} / Year ${year} / Section ${section}?`)) return;
    const staged = replace ? [] : [...items];
    for (const item of normalized) {
      const conflict = findConflict(item, staged);
      if (conflict) {
        setError(`Official class ${item.subject} overlaps with ${conflict.subject}. Fix the official data or reset to replace your schedule.`);
        return;
      }
      staged.push(item);
    }
    setBusy(true);
    setError('');
    try {
      const validated = normalized.map((item, index) => {
        const result = validateClass(item);
        if (result.error) throw new Error(`Official row ${index + 1}: ${result.error}`);
        return result.value;
      });
      let next;
      if (session?.user?.id) {
        next = await api('/timetable/personal/reset', { method: 'PUT', body: JSON.stringify({ entries: replace ? validated : [...items, ...validated] }) });
      } else {
        next = (replace ? validated : [...items, ...validated]).map((item) => ({ ...item, id: item.id || createId() }));
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      }
      setItems(next);
      setNotice(replace ? 'Timetable reset to the selected official schedule.' : 'Official classes added to your timetable.');
    } catch (importError) {
      setError(`Could not import the official timetable: ${importError.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl p-4 pb-10 lg:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-600">{session ? 'Synced to your account' : 'Saved in this browser only'}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">My timetable</h1>
          {!session && <p className="mt-1 text-xs text-slate-600">Sign in to sync your classes across devices. <Link to="/auth" className="font-semibold text-blue-700 underline">Sign in</Link></p>}
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button type="button" onClick={openNew} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700"><Plus className="h-4 w-4" />Add class</button>
          <button type="button" onClick={() => importRef.current?.click()} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"><FileUp className="h-4 w-4" />Import</button>
          <input ref={importRef} className="hidden" type="file" accept=".csv,.json,text/csv,application/json" onChange={handleFileImport} />
          <details className="relative">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"><Download className="h-4 w-4" />Export</summary>
            <div className="absolute right-0 z-20 mt-2 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
              <button type="button" onClick={() => downloadFile('campuspilot-timetable.json', JSON.stringify(items, null, 2), 'application/json')} className="block min-h-10 w-full rounded-lg px-3 text-left text-sm hover:bg-slate-50">Download JSON</button>
              <button type="button" onClick={() => downloadFile('campuspilot-timetable.csv', toCSV(items), 'text/csv')} className="block min-h-10 w-full rounded-lg px-3 text-left text-sm hover:bg-slate-50">Download CSV</button>
              <button type="button" onClick={() => downloadFile('campuspilot-timetable.ics', toICS(items), 'text/calendar')} className="block min-h-10 w-full rounded-lg px-3 text-left text-sm hover:bg-slate-50">Download calendar</button>
              <button type="button" onClick={() => window.print()} className="block min-h-10 w-full rounded-lg px-3 text-left text-sm hover:bg-slate-50">Print / Save PDF</button>
            </div>
          </details>
          <button type="button" onClick={() => downloadFile('campuspilot-timetable-template.csv', 'subject,day_of_week,start_time,end_time,room,faculty,class_type,color,notes\r\n', 'text/csv')} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"><FileDown className="h-4 w-4" /><span className="hidden sm:inline">CSV template</span></button>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <section className="rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-blue-900"><Clock3 className="h-4 w-4" />Next class</div>
          {nextClass ? <p className="mt-2 text-sm text-blue-900"><b>{nextClass.item.subject}</b> · {DAYS_BY_VALUE.get(Number(nextClass.item.day_of_week))?.label} {formatTime(nextClass.item.start_time)} · {nextClass.item.room || 'Room not set'} · starts in {formatCountdown(nextClass.startAt.getTime() - now)}</p> : <p className="mt-2 text-sm text-blue-900">No upcoming classes. Add a class to get started.</p>}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><CalendarDays className="h-4 w-4" />Today</div>
          <p className="mt-2 text-sm text-slate-700">{todayClasses.length ? `${todayClasses.length} scheduled class${todayClasses.length === 1 ? '' : 'es'} today.` : 'No classes on your timetable today.'}</p>
        </section>
      </div>

      {error && !formOpen && <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {notice && <div role="status" className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</div>}
      {loading ? (
        <div role="status" className="mt-6 animate-pulse rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">Loading your timetable...</div>
      ) : (
        <>
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold text-slate-900">Schedule view</h2>
              <div role="group" aria-label="Timetable view" className="flex rounded-xl bg-slate-100 p-1">
                {['week', 'today', 'day'].map((option) => (
                  <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)} className={`min-h-9 rounded-lg px-3 text-xs font-semibold capitalize ${view === option ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-700 hover:text-slate-900'}`}>{option === 'today' ? 'Today list' : option}</button>
                ))}
              </div>
            </div>
            {view === 'day' && (
              <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-7">
                {days.map((day) => <button key={day.value} type="button" aria-pressed={selectedDay === day.value} onClick={() => setSelectedDay(day.value)} className={`min-h-10 rounded-xl text-xs font-semibold ${selectedDay === day.value ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{day.label}</button>)}
              </div>
            )}
          </section>

          <div className="mt-4">
            {view === 'week' && <WeeklyGrid classes={items} onSlotClick={openSlot} onEdit={openEdit} />}
            {view === 'week' && (
              <div className="space-y-4 md:hidden">
                {days.map((day) => {
                  const dayItems = items.filter((item) => Number(item.day_of_week) === day.value).sort((a, b) => a.start_time.localeCompare(b.start_time));
                  return <section key={day.value} className="rounded-2xl border border-slate-200 bg-white p-4"><h2 className="mb-3 font-semibold text-slate-900">{day.label}</h2>{dayItems.length ? <div className="space-y-2">{dayItems.map((item) => <ClassCard key={item.id} item={item} onEdit={openEdit} onDuplicate={duplicateClass} onDelete={deleteClass} />)}</div> : <p className="text-sm text-slate-600">No classes</p>}</section>;
                })}
              </div>
            )}
            {view === 'today' && (todayClasses.length ? <div className="space-y-2">{todayClasses.map((item) => <ClassCard key={item.id} item={item} onEdit={openEdit} onDuplicate={duplicateClass} onDelete={deleteClass} />)}</div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-600">No classes scheduled for today.</div>)}
            {view === 'day' && (dayClasses.length ? <div className="space-y-2">{dayClasses.map((item) => <ClassCard key={item.id} item={item} onEdit={openEdit} onDuplicate={duplicateClass} onDelete={deleteClass} />)}</div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-600">No classes scheduled for {DAYS_BY_VALUE.get(selectedDay)?.label}.</div>)}
          </div>
        </>
      )}

      <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 print:hidden">
        <h2 className="font-semibold text-slate-900">Start from an official timetable</h2>
        <p className="mt-1 text-sm text-slate-600">An administrator can update <code className="break-all rounded bg-slate-100 px-1">frontend/public/data/timetable.json</code> with branch, year, section, and class entries. Importing copies those classes into your personal schedule.</p>
        {officialError && <p role="alert" className="mt-3 text-sm text-red-700">{officialError}</p>}
        {!branches.length ? <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">No official schedules are configured yet. You can still add classes or import your own CSV/JSON.</p> : (
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <label className="text-xs font-semibold text-slate-700">Branch<select value={branch} onChange={(event) => { setBranch(event.target.value); setYear(''); setSection(''); }} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="">Select branch</option>{branches.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label className="text-xs font-semibold text-slate-700">Year<select value={year} onChange={(event) => { setYear(event.target.value); setSection(''); }} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="">Select year</option>{years.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label className="text-xs font-semibold text-slate-700">Section<select value={section} onChange={(event) => setSection(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="">Select section</option>{sections.map((value) => <option key={value}>{value}</option>)}</select></label>
            <div className="flex items-end gap-2"><button type="button" disabled={!selectedOfficial.length || busy} onClick={() => importOfficial(false)} className="min-h-11 flex-1 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white disabled:opacity-50">Add selected</button><button type="button" aria-label="Reset to official timetable" disabled={!selectedOfficial.length || busy} onClick={() => importOfficial(true)} className="min-h-11 rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-800 disabled:opacity-50" title="Replace your schedule after confirmation"><RotateCcw className="h-4 w-4" /></button></div>
          </div>
        )}
      </section>

      {formOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4 print:hidden" onKeyDown={(event) => { if (event.key === 'Escape') { setEditing(null); setFormOpen(false); } }} onMouseDown={(event) => { if (event.target === event.currentTarget) { setEditing(null); setFormOpen(false); } }}>
          <section role="dialog" aria-modal="true" aria-labelledby="class-form-title" className="my-auto max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between"><h2 id="class-form-title" className="text-lg font-bold text-slate-900">{editing ? 'Edit class' : 'Add class'}</h2><button type="button" aria-label="Close class form" onClick={() => { setEditing(null); setFormOpen(false); }} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
            <form onSubmit={submitClass} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-800 sm:col-span-2">Subject<input required maxLength={120} autoFocus value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3" /></label>
              <label className="text-sm font-medium text-slate-800">Day<select value={form.day_of_week} onChange={(event) => setForm({ ...form, day_of_week: Number(event.target.value) })} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3">{days.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}</select></label>
              <label className="text-sm font-medium text-slate-800">Type<select value={form.class_type} onChange={(event) => setForm({ ...form, class_type: event.target.value })} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3"><option value="lecture">Lecture</option><option value="lab">Lab</option><option value="tutorial">Tutorial</option></select></label>
              <label className="text-sm font-medium text-slate-800">Start time<input required type="time" value={form.start_time} onChange={(event) => setForm({ ...form, start_time: event.target.value })} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3" /></label>
              <label className="text-sm font-medium text-slate-800">End time<input required type="time" value={form.end_time} onChange={(event) => setForm({ ...form, end_time: event.target.value })} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3" /></label>
              <label className="text-sm font-medium text-slate-800">Room<input maxLength={100} value={form.room} onChange={(event) => setForm({ ...form, room: event.target.value })} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3" /></label>
              <label className="text-sm font-medium text-slate-800">Faculty<input maxLength={120} value={form.faculty} onChange={(event) => setForm({ ...form, faculty: event.target.value })} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3" /></label>
              <label className="text-sm font-medium text-slate-800">Color<span className="mt-1 flex h-11 items-center gap-3 rounded-xl border border-slate-300 px-3"><input aria-label="Class color" type="color" value={form.color} onChange={(event) => setForm({ ...form, color: event.target.value })} className="h-8 w-10 border-0 p-0" /><span className="text-xs text-slate-600">{form.color}</span></span></label>
              <label className="text-sm font-medium text-slate-800 sm:col-span-2">Notes<textarea maxLength={2000} rows={3} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3" /></label>
              {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
              <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => { setEditing(null); setFormOpen(false); }} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800">Cancel</button><button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Saving...' : 'Save class'}</button></div>
            </form>
          </section>
        </div>
      ) : null}
      <style>{`@media print { body { background: white !important; } aside, header, button, details, input, select, textarea { display: none !important; } main { padding: 0 !important; } }`}</style>
    </div>
  );
}
