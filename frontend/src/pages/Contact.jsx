import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

export default function Contact() {
  const { session } = useAuth();
  const [category, setCategory] = useState('general');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api('/feedback', { method: 'POST', body: JSON.stringify({ category, message }) });
      setMessage('');
      setSuccess('Thank you. Your feedback was saved for your campus administrator.');
    } catch (submitError) {
      setError(`Feedback could not be sent: ${submitError.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-12 text-slate-900 sm:py-16">
      <article className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <Link to="/" className="text-sm font-semibold text-blue-700 hover:underline">CampusPilot AI</Link>
        <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">Contact and feedback</h1>
        <p className="mt-5 text-base leading-7 text-slate-700">For academic records, deadlines, or campus policies, contact the relevant office at your college. Signed-in users can send product feedback to their campus administrator below.</p>
        {session ? (
          <form onSubmit={submit} className="mt-7 space-y-4">
            <label className="block text-sm font-semibold text-slate-800">Feedback category<select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3"><option value="general">General</option><option value="bug">Report a problem</option><option value="feature">Feature request</option><option value="accessibility">Accessibility</option></select></label>
            <label className="block text-sm font-semibold text-slate-800">Message<textarea required minLength={3} maxLength={2000} rows={5} value={message} onChange={(event) => setMessage(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3" placeholder="Describe your feedback (up to 2000 characters)." /></label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            {success && <p role="status" className="text-sm text-green-700">{success}</p>}
            <button type="submit" disabled={busy || message.trim().length < 3} className="min-h-11 rounded-xl bg-blue-600 px-4 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Sending...' : 'Send feedback'}</button>
          </form>
        ) : <Link to="/auth" className="mt-7 inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 font-semibold text-white hover:bg-blue-700">Sign in to send feedback</Link>}
      </article>
    </main>
  );
}
