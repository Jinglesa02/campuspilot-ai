import { Link } from 'react-router-dom';

export default function Privacy() {
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-12 text-slate-900 sm:py-16">
      <article className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <Link to="/" className="text-sm font-semibold text-blue-700 hover:underline">CampusPilot AI</Link>
        <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">Privacy notice</h1>
        <p className="mt-5 text-base leading-7 text-slate-700">CampusPilot stores account and academic data in Supabase to provide its features. Chat messages, answer ratings, contact feedback, reminders, and uploaded document records are stored for signed-in accounts. Uploaded files and relevant campus-document excerpts may be sent to the configured AI provider when you ask a question.</p>
        <p className="mt-4 text-base leading-7 text-slate-700">Personal timetable entries are saved in this browser’s local storage for guests. When signed in, timetable entries are saved to the account’s Supabase data so they can be used across devices. Browser reminder notifications are optional, require permission, and are delivered only while CampusPilot is open. Do not enter sensitive personal information into chats or notes.</p>
        <p className="mt-4 text-base leading-7 text-slate-700">Administrators should provide the institution’s full privacy policy, retention period, and contact details before collecting real student records.</p>
        <Link to="/contact" className="mt-7 inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 font-semibold text-slate-800 hover:bg-slate-100">Contact and feedback</Link>
      </article>
    </main>
  );
}
