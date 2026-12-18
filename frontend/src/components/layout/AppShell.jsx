import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BarChart3, Bell, Bot, CalendarDays, ChevronLeft, ClipboardCheck, FileText, GraduationCap, LayoutDashboard, LogOut, Menu, MessageSquareText, Settings, ShieldCheck, Trash2, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';

const INITIAL_TIMESTAMP = Date.now();

const navItems = [
  ['/dashboard', LayoutDashboard, 'Dashboard'], ['/chat', MessageSquareText, 'AI Chat'],
  ['/documents', FileText, 'Documents'], ['/attendance', ClipboardCheck, 'Attendance'],
  ['/campus', GraduationCap, 'Campus info'],
  ['/timetable', CalendarDays, 'Timetable'], ['/exams', Bot, 'Examinations'],
  ['/analytics', BarChart3, 'Analytics'], ['/settings', Settings, 'Settings'],
];

export default function AppShell() {
  const [open, setOpen] = useState(true);
  const [mobile, setMobile] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [notificationError, setNotificationError] = useState('');
  const [reminderFormOpen, setReminderFormOpen] = useState(false);
  const [reminderForm, setReminderForm] = useState({ title: '', details: '', category: 'deadline', remindAt: '' });
  const [now, setNow] = useState(INITIAL_TIMESTAMP);
  const notifiedIds = useRef(new Set());
  const { profile, logout } = useAuth();
  const navigate = useNavigate();
  async function signOut() { await logout(); navigate('/'); }
  useEffect(() => {
    let active = true;
    async function refreshNotifications() {
      const results = await Promise.allSettled([api('/notifications'), api('/reminders')]);
      if (!active) return;
      if (results[0].status === 'fulfilled') setNotifications(results[0].value);
      if (results[1].status === 'fulfilled') setReminders(results[1].value);
      const failures = results.filter((result) => result.status === 'rejected');
      if (failures.length) setNotificationError(failures.map((result) => result.reason.message).join('; '));
      else setNotificationError('');
    }
    refreshNotifications();
    const timer = window.setInterval(refreshNotifications, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [profile?.id]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const due = reminders.filter((reminder) => !reminder.notified_at && Date.parse(reminder.remind_at) <= now);
    due.forEach((reminder) => {
      if (notifiedIds.current.has(reminder.id)) return;
      notifiedIds.current.add(reminder.id);
      try {
        new Notification(reminder.title, { body: reminder.details || 'Your CampusPilot reminder is due.' });
        api(`/reminders/${reminder.id}/acknowledge`, { method: 'POST' })
          .then(() => setReminders((current) => current.map((item) => item.id === reminder.id ? { ...item, notified_at: new Date().toISOString() } : item)))
          .catch((notifyError) => setNotificationError(`Browser alert was shown, but the reminder status could not be saved: ${notifyError.message}`));
      } catch (notifyError) {
        setNotificationError(`Browser notification failed: ${notifyError.message}`);
      }
    });
  }, [now, reminders]);

  async function markNotificationRead(notification) {
    try {
      await api(`/notifications/${notification.id}/read`, { method: 'PUT' });
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, is_read: true } : item));
    } catch (markError) {
      setNotificationError(`Notification could not be marked read: ${markError.message}`);
    }
  }

  async function createReminder(event) {
    event.preventDefault();
    setNotificationError('');
    try {
      const data = await api('/reminders', {
        method: 'POST',
        body: JSON.stringify({
          title: reminderForm.title,
          details: reminderForm.details,
          category: reminderForm.category,
          remind_at: new Date(reminderForm.remindAt).toISOString(),
        }),
      });
      setReminders((current) => [...current, data].sort((a, b) => a.remind_at.localeCompare(b.remind_at)));
      setReminderForm({ title: '', details: '', category: 'deadline', remindAt: '' });
      setReminderFormOpen(false);
    } catch (createError) {
      setNotificationError(`Reminder could not be saved: ${createError.message}`);
    }
  }

  async function deleteReminder(reminder) {
    try {
      await api(`/reminders/${reminder.id}`, { method: 'DELETE' });
      setReminders((current) => current.filter((item) => item.id !== reminder.id));
    } catch (deleteError) {
      setNotificationError(`Reminder could not be deleted: ${deleteError.message}`);
    }
  }

  async function enableBrowserAlerts() {
    if (!('Notification' in window)) {
      setNotificationError('This browser does not support desktop notifications. In-app reminders remain available while CampusPilot is open.');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') setNotificationError('');
    else setNotificationError('Browser alerts were not enabled. Due reminders remain visible in this panel.');
  }

  const items = [...navItems];
  if (profile?.role === 'faculty' || profile?.role === 'admin') items.push(['/faculty', Users, 'Faculty']);
  if (profile?.role === 'admin') items.push(['/admin', ShieldCheck, 'Admin']);
  const dueReminders = reminders.filter((reminder) => !reminder.notified_at && Date.parse(reminder.remind_at) <= now);
  const unreadCount = notifications.filter((notification) => !notification.is_read).length + dueReminders.length;
  const browserAlertsAvailable = typeof window !== 'undefined' && 'Notification' in window;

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
            <div className="relative">
              <button type="button" aria-label="Notifications and reminders" aria-expanded={notificationsOpen} aria-controls="notification-panel" onClick={() => setNotificationsOpen(!notificationsOpen)} className="relative rounded-xl p-2 text-slate-600 hover:bg-slate-100"><Bell className="h-5 w-5" />{unreadCount > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{unreadCount > 9 ? '9+' : unreadCount}</span>}</button>
              {notificationsOpen && <section id="notification-panel" aria-label="Notifications and reminders" className="absolute right-0 z-50 mt-2 max-h-[75vh] w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl">
                <div className="flex items-center justify-between"><h2 className="font-semibold">Notifications</h2><button type="button" onClick={() => setReminderFormOpen(!reminderFormOpen)} className="text-xs font-semibold text-blue-700">{reminderFormOpen ? 'Cancel' : 'Add reminder'}</button></div>
                {notificationError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2 text-xs text-red-800">{notificationError}</p>}
                <div className="mt-3 space-y-2">{notifications.length ? notifications.slice(0, 10).map((notification) => <article key={notification.id} className={`rounded-xl p-3 ${notification.is_read ? 'bg-slate-50' : 'bg-blue-50'}`}><div className="flex justify-between gap-2"><p className="text-sm font-semibold">{notification.title}</p>{!notification.is_read && <button type="button" onClick={() => markNotificationRead(notification)} className="text-[11px] font-semibold text-blue-800">Mark read</button>}</div><p className="mt-1 text-xs leading-5 text-slate-700">{notification.message}</p><p className="mt-1 text-[10px] text-slate-600">{new Date(notification.created_at).toLocaleString()}</p></article>) : <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">No notifications.</p>}</div>
                <div className="mt-4 border-t border-slate-200 pt-3"><h3 className="text-sm font-semibold">Reminders</h3><p className="mt-1 text-[11px] text-slate-600">Browser alerts work while CampusPilot is open; enable them below for desktop notifications.</p>
                  {(!browserAlertsAvailable || Notification.permission !== 'granted') && <button type="button" onClick={enableBrowserAlerts} className="mt-2 min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50">Enable browser alerts</button>}
                  {reminderFormOpen && <form onSubmit={createReminder} className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
                    <label className="block text-xs font-semibold">Title<input required maxLength={120} value={reminderForm.title} onChange={(event) => setReminderForm({ ...reminderForm, title: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm" /></label>
                    <label className="block text-xs font-semibold">Category<select value={reminderForm.category} onChange={(event) => setReminderForm({ ...reminderForm, category: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"><option value="deadline">Deadline</option><option value="event">Event</option><option value="exam">Exam</option><option value="custom">Other</option></select></label>
                    <label className="block text-xs font-semibold">Remind me at<input required type="datetime-local" value={reminderForm.remindAt} onChange={(event) => setReminderForm({ ...reminderForm, remindAt: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm" /></label>
                    <label className="block text-xs font-semibold">Details (optional)<input maxLength={500} value={reminderForm.details} onChange={(event) => setReminderForm({ ...reminderForm, details: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm" /></label>
                    <button type="submit" className="min-h-9 w-full rounded-lg bg-blue-600 text-xs font-semibold text-white">Save reminder</button>
                  </form>}
                  <div className="mt-2 space-y-2">{reminders.length ? reminders.slice(0, 10).map((reminder) => <article key={reminder.id} className={`flex items-start justify-between gap-2 rounded-xl p-3 ${!reminder.notified_at && Date.parse(reminder.remind_at) <= now ? 'bg-amber-50' : 'bg-slate-50'}`}><div><p className="text-sm font-semibold">{reminder.title}</p><p className="text-[11px] capitalize text-slate-600">{reminder.category} · {new Date(reminder.remind_at).toLocaleString()}</p>{reminder.details && <p className="mt-1 text-xs text-slate-700">{reminder.details}</p>}{!reminder.notified_at && Date.parse(reminder.remind_at) <= now && <p className="mt-1 text-xs font-semibold text-amber-900">Due now</p>}</div><button type="button" aria-label={`Delete reminder ${reminder.title}`} onClick={() => deleteReminder(reminder)} className="rounded-lg p-1 text-slate-600 hover:bg-white hover:text-red-700"><Trash2 className="h-4 w-4" /></button></article>) : <p className="mt-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">No reminders yet. Add one for an exam, event, or deadline.</p>}</div>
                </div>
              </section>}
            </div>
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
