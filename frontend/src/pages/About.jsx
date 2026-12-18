import { Link } from 'react-router-dom';

export default function About() {
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-12 text-slate-900 sm:py-16">
      <article className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <Link to="/" className="text-sm font-semibold text-blue-700 hover:underline">CampusPilot AI</Link>
        <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">About CampusPilot AI</h1>
        <p className="mt-5 text-base leading-7 text-slate-700">CampusPilot AI brings campus information and student tools together: academic records, timetables, examinations, campus documents, and an AI assistant.</p>
        <p className="mt-4 text-base leading-7 text-slate-700">The assistant is intended to support campus-related questions. Users should confirm important academic decisions with their college or department.</p>
        <Link to="/contact" className="mt-7 inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 font-semibold text-white hover:bg-blue-700">Contact and feedback</Link>
      </article>
    </main>
  );
}
