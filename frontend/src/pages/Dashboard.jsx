import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, ClipboardCheck, FileText, MessageSquareText } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { getNextClass } from '../utils/timetable';

const INITIAL_TIMESTAMP = Date.now();
const INITIAL_DAY = new Date(INITIAL_TIMESTAMP).getDay();

function countdown(milliseconds) {
  const minutes = Math.max(0, Math.ceil(milliseconds / 60_000));
  if (minutes < 1) return 'starting now';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remaining = minutes % 60;
  if (days) return `in ${days}d ${hours}h`;
  if (hours) return `in ${hours}h ${remaining}m`;
  return `in ${remaining}m`;
}

export default function Dashboard() {
  const { profile, session } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState({ percentage:0, attended:0, total:0 });
  const [classes, setClasses] = useState([]);
  const [exams, setExams] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [now, setNow] = useState(INITIAL_TIMESTAMP);
  const [todayDay, setTodayDay] = useState(INITIAL_DAY);
  useEffect(() => {
    let active = true;
    Promise.allSettled([api('/attendance/summary'), api('/timetable/personal'), api('/exams/upcoming')]).then(([attendance, timetable, upcoming]) => {
      if (!active) return;
      if (attendance.status === 'fulfilled') setSummary(attendance.value);
      if (timetable.status === 'fulfilled') setClasses(timetable.value);
      else setLoadError(`Your personal timetable could not be loaded: ${timetable.reason.message}`);
      if (upcoming.status === 'fulfilled') setExams(upcoming.value);
    });
    return () => { active = false; };
  }, [session?.user?.id]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      setTodayDay(new Date(current).getDay());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const today = classes.filter((item) => Number(item.day_of_week) === todayDay).sort((a, b) => a.start_time.localeCompare(b.start_time));
  const nextClass = getNextClass(classes, now);
  const cards = [
    {label:'Attendance',value:`${summary.percentage}%`,detail:`${summary.attended} of ${summary.total} sessions`,icon:ClipboardCheck,color:'text-green-600 bg-green-50',path:'/attendance'},
    {label:'Today\'s classes',value:today.length,detail:'Scheduled sessions',icon:CalendarDays,color:'text-blue-600 bg-blue-50',path:'/timetable'},
    {label:'Upcoming exams',value:exams.length,detail:'Next academic assessments',icon:FileText,color:'text-violet-600 bg-violet-50',path:'/exams'},
  ];
  return (
    <div className="mx-auto max-w-7xl p-4 lg:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">Good to see you</p><h1 className="mt-1 text-2xl font-bold tracking-tight lg:text-3xl">Welcome, {profile?.full_name || 'Campus User'}</h1></div><button onClick={()=>navigate('/chat')} className="flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"><MessageSquareText className="h-4 w-4"/>Ask CampusPilot</button></div>
      {loadError && <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{loadError} Apply the personal timetable schema and RLS updates if this deployment has not been migrated.</p>}
      <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{cards.map(({label,value,detail,icon:Icon,color,path}) => <button key={label} onClick={()=>navigate(path)} className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"><div className="flex items-center justify-between"><div className={`grid h-11 w-11 place-items-center rounded-xl ${color}`}><Icon className="h-5 w-5"/></div><ArrowRight className="h-4 w-4 text-slate-300"/></div><p className="mt-5 text-sm font-medium text-slate-500">{label}</p><p className="mt-1 text-3xl font-bold">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></button>)}</div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">Today’s timetable</h2><button onClick={()=>navigate('/timetable')} className="text-xs font-semibold text-blue-700">View all</button></div>{today.length ? <div className="mt-4 space-y-2">{today.map((item,i)=><div key={item.id||i} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3"><div className="w-16 text-xs font-semibold text-slate-600">{item.start_time?.slice(0,5)}</div><div className="h-8 w-1 rounded-full bg-blue-500"/><div><p className="text-sm font-semibold">{item.subject}</p><p className="text-xs text-slate-600">{item.room||'Room not set'}{item.faculty ? ` · ${item.faculty}` : ''}</p></div></div>)}</div> : <div className="mt-4 rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-600"><p>No classes scheduled today</p><button onClick={()=>navigate('/timetable')} className="mt-2 font-semibold text-blue-700">Add a class</button></div>}</section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Upcoming examinations</h2>{exams.length ? <div className="mt-4 space-y-3">{exams.slice(0,4).map((exam,i)=><div key={exam.id||i} className="flex gap-3"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-violet-50 text-center"><b className="text-sm text-violet-700">{exam.exam_date?.slice(8)||'--'}</b></div><div><p className="text-sm font-semibold">{exam.exam_name}</p><p className="text-xs text-slate-500">{exam.subjects?.subject_name} • {exam.start_time||'Time TBD'}</p></div></div>)}</div> : <div className="mt-4 rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">No upcoming examinations</div>}</section>
      </div>
      <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-5">
        <div><p className="text-sm font-semibold text-blue-950">Next class</p>{nextClass ? <p className="mt-1 text-sm text-blue-900"><b>{nextClass.item.subject}</b> · {nextClass.item.start_time.slice(0,5)} · {nextClass.item.room || 'Room not set'} · {countdown(nextClass.startAt.getTime() - now)}</p> : <p className="mt-1 text-sm text-blue-900">No upcoming class on your personal timetable.</p>}</div>
        <button onClick={()=>navigate('/timetable')} className="min-h-10 rounded-xl border border-blue-200 bg-white px-4 text-sm font-semibold text-blue-800 hover:bg-blue-100">Edit timetable</button>
      </section>
    </div>
  );
}
