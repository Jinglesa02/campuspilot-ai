import { Link } from 'react-router-dom';
import { ArrowRight, Bot, CalendarDays, FileText, GraduationCap, ShieldCheck } from 'lucide-react';

export default function Landing() {
  const features = [
    [Bot,'AI campus assistant','Ask questions, prepare for exams, and get contextual academic help.'],
    [CalendarDays,'Academic services','View attendance, timetables, examinations, and announcements.'],
    [FileText,'Document intelligence','Upload approved PDFs and ask evidence-based questions.'],
    [ShieldCheck,'Secure role access','Protected student, faculty, and administrator experiences.'],
  ];
  return (
    <div className="min-h-screen bg-[#0B1020] text-white">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 lg:px-8">
        <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-500"><GraduationCap /></div><b className="text-lg">CampusPilot <span className="text-blue-400">AI</span></b></div>
        <div className="flex gap-2"><Link to="/auth" className="rounded-xl px-4 py-2 text-sm text-slate-300 hover:text-white">Sign in</Link><Link to="/auth?mode=register" className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500">Get started</Link></div>
      </nav>
      <main className="mx-auto max-w-7xl px-5 pb-16 pt-14 lg:px-8 lg:pt-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div><div className="mb-5 inline-flex rounded-full border border-blue-400/20 bg-blue-400/10 px-3 py-1 text-xs font-semibold text-blue-300">Intelligent campus productivity</div><h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight sm:text-6xl">Your academic life, unified.</h1><p className="mt-6 max-w-xl text-lg leading-8 text-slate-400">Access course information, academic records, exam preparation, and document-grounded answers from one secure AI assistant.</p><div className="mt-8 flex flex-wrap gap-3"><Link to="/auth?mode=register" className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold shadow-lg shadow-blue-950/30 hover:bg-blue-500">Start for free <ArrowRight className="h-4 w-4"/></Link><Link to="/auth" className="rounded-xl border border-slate-700 px-5 py-3 font-semibold hover:bg-slate-800">Sign in</Link></div></div>
          <div className="rounded-3xl border border-slate-700/70 bg-slate-900/60 p-5 shadow-2xl">
            <div className="mb-4 flex items-center gap-2 border-b border-slate-800 pb-4"><div className="h-2.5 w-2.5 rounded-full bg-red-400"/><div className="h-2.5 w-2.5 rounded-full bg-amber-400"/><div className="h-2.5 w-2.5 rounded-full bg-green-400"/><span className="ml-2 text-xs text-slate-500">CampusPilot Assistant</span></div>
            <div className="space-y-3"><div className="ml-auto max-w-[78%] rounded-2xl rounded-tr-sm bg-blue-600 px-4 py-3 text-sm">How many classes can I miss and keep 75% attendance?</div><div className="max-w-[82%] rounded-2xl rounded-tl-sm border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-slate-300">Based on your authorized record, I’ll calculate the maximum absences using the 75% target and clearly state my assumptions.</div><div className="rounded-xl border border-slate-700 p-3 text-xs text-slate-500">ATTENDANCE • REAL CAMPUS RECORDS</div></div>
          </div>
        </div>
        <div className="mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{features.map(([Icon,title,copy]) => <div key={title} className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5"><Icon className="h-5 w-5 text-blue-400"/><h3 className="mt-4 font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-400">{copy}</p></div>)}</div>
      </main>
      <footer className="border-t border-slate-800 px-5 py-7 text-sm text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 CampusPilot AI</p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/about" className="hover:text-white">About</Link>
            <Link to="/campus" className="hover:text-white">Campus information</Link>
            <Link to="/contact" className="hover:text-white">Contact and feedback</Link>
            <Link to="/privacy" className="hover:text-white">Privacy</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
