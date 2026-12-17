import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BarChart3, Bell, Bot, CalendarDays, ChevronLeft, ClipboardCheck, FileText, LayoutDashboard, LogOut, Menu, MessageSquareText, Settings, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const navItems = [
  ['/dashboard', LayoutDashboard, 'Dashboard'], ['/chat', MessageSquareText, 'AI Chat'],
  ['/documents', FileText, 'Documents'], ['/attendance', ClipboardCheck, 'Attendance'],
  ['/timetable', CalendarDays, 'Timetable'], ['/exams', Bot, 'Examinations'],
  ['/analytics', BarChart3, 'Analytics'], ['/settings', Settings, 'Settings'],
];

export default function AppShell() {
  const [open, setOpen] = useState(true);
  const [mobile, setMobile] = useState(false);
  const { profile, logout } = useAuth();
  const navigate = useNavigate();
  async function signOut() { await logout(); navigate('/'); }
  const items = [...navItems];
  if (profile?.role === 'faculty' || profile?.role === 'admin') items.push(['/faculty', Users, 'Faculty']);
  if (profile?.role === 'admin') items.push(['/admin', ShieldCheck, 'Admin']);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white transition-all duration-300 ${open ? 'w-64' : 'w-20'} ${mobile ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="h-16 flex items-center justify-between border-b border-slate-100 px-4">
          <button onClick={() => navigate('/dashboard')} className="flex items-center gap-2 text-left">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-600 text-white font-bold">CP</div>
            {open && <span className="font-semibold tracking-tight">CampusPilot <b className="text-blue-600">AI</b></span>}
          </button>
          <button aria-label="Collapse sidebar" onClick={() => setOpen(!open)} className="hidden rounded-lg p-2 text-slate-400 hover:bg-slate-100 lg:block"><ChevronLeft className={`h-4 w-4 transition ${open ? '' : 'rotate-180'}`} /></button>
        </div>
        <button onClick={() => navigate('/chat')} className={`mx-3 mt-4 flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 font-medium text-white shadow-sm hover:bg-blue-700 ${open ? 'px-4' : 'px-2'}`}><MessageSquareText className="h-4 w-4" />{open && 'New chat'}</button>
        <nav className="scrollbar mt-4 flex-1 space-y-1 overflow-y-auto px-3">
          {items.map(([path, Icon, label]) => (
            <NavLink key={path} to={path} onClick={() => setMobile(false)} className={({ isActive }) => `flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition ${isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'}`}>
              <Icon className="h-5 w-5 shrink-0" />{open && label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-100 p-3">
          <button onClick={signOut} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-600"><LogOut className="h-5 w-5" />{open && 'Sign out'}</button>
        </div>
      </aside>
      {mobile && <button aria-label="Close sidebar" className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden" onClick={() => setMobile(false)} />}
      <main className={`min-h-screen transition-all ${open ? 'lg:pl-64' : 'lg:pl-20'}`}>
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-8">
          <button aria-label="Open sidebar" onClick={() => setMobile(true)} className="rounded-lg p-2 hover:bg-slate-100 lg:hidden"><Menu className="h-5 w-5" /></button>
          <div className="ml-auto flex items-center gap-3">
            <button aria-label="Notifications" className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100"><Bell className="h-5 w-5" /><span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border-2 border-white bg-red-500" /></button>
            <button onClick={() => navigate('/settings')} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-slate-50">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">{profile?.full_name?.[0] || 'U'}</div>
              <div className="hidden text-left sm:block"><div className="text-xs font-semibold">{profile?.full_name || 'Campus User'}</div><div className="text-[11px] capitalize text-slate-500">{profile?.role || 'student'}</div></div>
            </button>
          </div>
        </header>
        <Outlet />
      </main>
    </div>
  );
}
