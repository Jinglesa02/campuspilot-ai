import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

function EmptySection({ children }) {
  return <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">{children}</p>;
}

export default function CampusInfo() {
  const { session } = useAuth();
  const [knowledge, setKnowledge] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api('/public/campus-knowledge')
      .then((data) => { if (active) setKnowledge(data); })
      .catch((loadError) => { if (active) setError(`Campus information could not be loaded: ${loadError.message}`); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function addEventReminder(event) {
    setError('');
    setNotice('');
    const dateTime = event.date?.includes('T') ? event.date : `${event.date}T${event.start_time || '09:00'}:00`;
    const startsAt = new Date(dateTime);
    const remindAt = new Date(startsAt.getTime() - 24 * 60 * 60 * 1000);
    if (!Number.isFinite(startsAt.getTime()) || remindAt <= new Date()) {
      setError('This event is less than 24 hours away. Add a custom reminder from the notifications panel instead.');
      return;
    }
    try {
      await api('/reminders', {
        method: 'POST',
        body: JSON.stringify({
          title: `${event.title} is tomorrow`,
          details: event.location || event.description || '',
          category: 'event',
          remind_at: remindAt.toISOString(),
        }),
      });
      setNotice(`Reminder set for ${event.title}.`);
    } catch (reminderError) {
      setError(`Reminder could not be saved: ${reminderError.message}`);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-sm font-semibold text-blue-700">Campus directory</p><h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Campus information</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-700">Events, frequently asked questions, and department contacts maintained by your institution.</p></div>
          <Link to="/chat" className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">Ask CampusPilot</Link>
        </div>
        {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
        {loading ? <div role="status" className="mt-6 animate-pulse rounded-2xl bg-white p-8 text-sm text-slate-600">Loading campus information...</div> : knowledge && (
          <div className="mt-7 grid gap-5 lg:grid-cols-3">
            <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-semibold">Events</h2><div className="mt-4 space-y-3">{knowledge.events?.length ? knowledge.events.map((event) => <article key={`${event.title}-${event.date}`} className="rounded-xl bg-slate-50 p-3"><h3 className="font-semibold">{event.title}</h3><p className="mt-1 text-xs text-slate-600">{[event.date, event.location].filter(Boolean).join(' · ')}</p>{event.description && <p className="mt-2 text-sm text-slate-700">{event.description}</p>}{session ? <button type="button" onClick={() => addEventReminder(event)} className="mt-3 min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-blue-50">Remind me 24 hours before</button> : <Link to="/auth" className="mt-3 inline-flex min-h-9 items-center text-xs font-semibold text-blue-700 underline">Sign in to set a reminder</Link>}</article>) : <EmptySection>No campus events have been added.</EmptySection>}</div></section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-semibold">FAQs</h2><div className="mt-4 space-y-3">{knowledge.faqs?.length ? knowledge.faqs.map((faq) => <article key={faq.question} className="rounded-xl bg-slate-50 p-3"><h3 className="font-semibold">{faq.question}</h3><p className="mt-2 text-sm leading-6 text-slate-700">{faq.answer}</p></article>) : <EmptySection>No campus FAQs have been added.</EmptySection>}</div></section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-semibold">Department contacts</h2><div className="mt-4 space-y-3">{knowledge.departmentContacts?.length ? knowledge.departmentContacts.map((contact) => <article key={`${contact.department}-${contact.office}`} className="rounded-xl bg-slate-50 p-3"><h3 className="font-semibold">{contact.department}</h3>{contact.office && <p className="mt-1 text-sm text-slate-700">{contact.office}</p>}{contact.email && <a className="mt-1 block break-all text-sm text-blue-700 underline" href={`mailto:${contact.email}`}>{contact.email}</a>}{contact.phone && <p className="mt-1 text-sm text-slate-700">{contact.phone}</p>}{contact.hours && <p className="mt-1 text-xs text-slate-600">{contact.hours}</p>}</article>) : <EmptySection>No department contacts have been added.</EmptySection>}</div></section>
          </div>
        )}
        <p className="mt-6 text-xs text-slate-600">The institution maintains this directory in <code className="rounded bg-white px-1">backend/src/data/campus-knowledge.json</code>. Confirm official details with your college.</p>
      </div>
    </main>
  );
}
