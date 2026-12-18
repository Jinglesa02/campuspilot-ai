import { useEffect, useState } from 'react';
import { ShieldCheck, Users } from 'lucide-react';
import { api } from '../services/api';

export default function Admin() {
  const [users, setUsers] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [message, setMessage] = useState('');
  const [view, setView] = useState('users');

  useEffect(() => {
    let active = true;
    Promise.allSettled([api('/admin/users'), api('/admin/feedback')]).then(([userResult, feedbackResult]) => {
      if (!active) return;
      if (userResult.status === 'fulfilled') setUsers(userResult.value);
      if (feedbackResult.status === 'fulfilled') setFeedback(feedbackResult.value);
      const failures = [userResult, feedbackResult].filter((result) => result.status === 'rejected');
      if (failures.length) setMessage(failures.map((result) => result.reason.message).join('; '));
    });
    return () => { active = false; };
  }, []);

  async function changeRole(user, role) {
    try {
      await api(`/admin/users/${user.id}`, { method: 'PUT', body: JSON.stringify({ role }) });
      setUsers((items) => items.map((item) => item.id === user.id ? { ...item, role } : item));
    } catch (error) {
      setMessage(`Role could not be updated: ${error.message}`);
    }
  }

  return (
    <div className="mx-auto max-w-6xl p-4 lg:p-8">
      <p className="text-sm text-slate-600">System control</p><h1 className="mt-1 text-2xl font-bold text-slate-900 lg:text-3xl">Admin portal</h1>
      {message && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{message}</p>}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5"><Users className="h-5 w-5 text-blue-700" /><p className="mt-4 text-sm text-slate-600">Registered users</p><p className="mt-1 text-3xl font-bold">{users.length}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5"><ShieldCheck className="h-5 w-5 text-green-700" /><p className="mt-4 text-sm text-slate-600">Role checks</p><p className="mt-1 text-3xl font-bold">Active</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-600">Feedback waiting for review</p><p className="mt-1 text-3xl font-bold">{feedback.filter((item) => item.status === 'new').length}</p></div>
      </div>
      <div className="mt-5 flex gap-2" role="tablist" aria-label="Admin sections">
        {['users', 'feedback'].map((section) => <button key={section} type="button" role="tab" aria-selected={view === section} onClick={() => setView(section)} className={`min-h-10 rounded-xl px-4 text-sm font-semibold capitalize ${view === section ? 'bg-blue-600 text-white' : 'bg-white text-slate-700'}`}>{section}</button>)}
      </div>
      {view === 'users' ? (
        <section className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-5"><h2 className="font-semibold">User management</h2></div>
          <div className="divide-y divide-slate-200">{users.map((user) => <div key={user.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div><p className="text-sm font-semibold text-slate-900">{user.full_name || 'Unnamed user'}</p><p className="text-xs text-slate-600">{user.email}</p></div><label className="text-xs font-semibold text-slate-700">Role<select aria-label={`Role for ${user.email}`} value={user.role} onChange={(event) => changeRole(user, event.target.value)} className="ml-2 h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm"><option value="student">Student</option><option value="faculty">Faculty</option><option value="admin">Admin</option></select></label></div>)}</div>
        </section>
      ) : (
        <section className="mt-3 space-y-3">
          {feedback.length ? feedback.map((item) => <article key={`${item.category}-${item.id}`} className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-semibold capitalize text-slate-900">{item.category} feedback</h2><p className="mt-1 text-xs text-slate-600">{item.profiles?.full_name || 'User'} · {item.profiles?.email || 'Email unavailable'}{item.rating ? ` · ${item.rating === 'up' ? 'Helpful' : 'Not helpful'}` : ''}</p></div><span className="rounded-full bg-slate-100 px-2 py-1 text-xs capitalize text-slate-700">{item.status}</span></div><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-800">{item.message}</p>{item.answerText && <details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-blue-700">View rated answer</summary><p className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-700">{item.answerText}</p></details>}<p className="mt-3 text-[11px] text-slate-600">{new Date(item.created_at).toLocaleString()}</p></article>) : <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">No feedback has been submitted.</p>}
        </section>
      )}
    </div>
  );
}
