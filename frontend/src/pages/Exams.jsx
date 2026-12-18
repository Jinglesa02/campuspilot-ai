import { useEffect, useState } from 'react';
import { Bell, CalendarDays } from 'lucide-react';
import { api } from '../services/api';

export default function Exams() {
  const [exams, setExams] = useState([]);
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState(10);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api('/exams')
      .then((data) => { if (active) setExams(data); })
      .catch((loadError) => { if (active) setError(`Examinations could not be loaded: ${loadError.message}`); });
    return () => { active = false; };
  }, []);

  async function generate(event) {
    event.preventDefault();
    setError('');
    try {
      setResult('Generating practice questions...');
      const data = await api('/exams/practice-questions', { method: 'POST', body: JSON.stringify({ subject, topic, count }) });
      setResult(data.content);
    } catch (generateError) {
      setResult('');
      setError(`Practice questions could not be generated: ${generateError.message}`);
    }
  }

  async function addReminder(exam) {
    setError('');
    setNotice('');
    const startsAt = new Date(`${exam.exam_date}T${(exam.start_time || '09:00').slice(0, 5)}:00`);
    const remindAt = new Date(startsAt.getTime() - 24 * 60 * 60 * 1000);
    if (!Number.isFinite(startsAt.getTime()) || remindAt <= new Date()) {
      setError('This exam is less than 24 hours away. Add a custom reminder from the notifications panel instead.');
      return;
    }
    try {
      await api('/reminders', {
        method: 'POST',
        body: JSON.stringify({
          title: `${exam.exam_name} is tomorrow`,
          details: `${exam.subjects?.subject_name || 'Exam'} · ${exam.start_time || 'Time TBD'} · ${exam.room_number || 'Room not set'}`,
          category: 'exam',
          remind_at: remindAt.toISOString(),
        }),
      });
      setNotice(`Reminder set for ${exam.exam_name}.`);
    } catch (reminderError) {
      setError(`Reminder could not be saved: ${reminderError.message}`);
    }
  }

  return (
    <div className="mx-auto max-w-6xl p-4 lg:p-8">
      <p className="text-sm text-slate-600">Assessment center</p><h1 className="mt-1 text-2xl font-bold text-slate-900 lg:text-3xl">Examinations</h1>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_380px]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold text-slate-900">Examination schedule</h2><div className="mt-4 space-y-3">{exams.map((exam) => <article key={exam.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4"><div className="flex min-w-0 items-center gap-4"><div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-800"><b>{exam.exam_date?.slice(8) || '--'}</b></div><div className="min-w-0"><p className="font-semibold text-slate-900">{exam.exam_name}</p><p className="mt-1 text-xs text-slate-700">{exam.subjects?.subject_name || 'Subject'} · {exam.exam_date} · {exam.start_time || 'Time TBD'}</p><p className="text-xs text-slate-600">{exam.room_number || 'Room not set'}</p></div></div><button type="button" onClick={() => addReminder(exam)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-blue-50"><Bell className="h-4 w-4" /><span>Remind me</span></button></article>)}{!exams.length && <div className="rounded-xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-600"><CalendarDays className="mx-auto mb-2 h-5 w-5" />No examinations scheduled</div>}</div></section>
        <aside className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold text-slate-900">Generate practice questions</h2><form onSubmit={generate} className="mt-4 space-y-3"><label className="block text-sm font-medium text-slate-800">Subject<input required value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Subject" className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm" /></label><label className="block text-sm font-medium text-slate-800">Topic (optional)<input value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="Topic" className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm" /></label><label className="block text-sm font-medium text-slate-800">Question count<select value={count} onChange={(event) => setCount(Number(event.target.value))} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value={5}>5 questions</option><option value={10}>10 questions</option><option value={20}>20 questions</option></select></label><button className="h-11 w-full rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700">Generate</button></form>{result && <pre className="mt-4 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-800">{result}</pre>}</aside>
      </div>
    </div>
  );
}
