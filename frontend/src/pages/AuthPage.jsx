import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState(params.get('mode') === 'register' ? 'register' : 'login');
  const [form, setForm] = useState({ fullName:'', email:'', password:'', role:'student' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const frontendConfigured = Boolean(
    import.meta.env.VITE_SUPABASE_URL &&
    import.meta.env.VITE_SUPABASE_ANON_KEY &&
    !import.meta.env.VITE_SUPABASE_URL.includes('placeholder')
  );
  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      if (!frontendConfigured) {
        throw new Error('Setup required: add your Supabase URL and anon key to frontend/.env.local.');
      }
      const result = mode === 'login' ? await login(form.email, form.password) : await register(form);
      if (result.error) throw result.error;
      navigate('/dashboard');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_480px]">
      <div className="hidden bg-[#0B1020] p-12 text-white lg:flex lg:flex-col lg:justify-between"><Link to="/" className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600"><GraduationCap/></div><b>CampusPilot AI</b></Link><div><blockquote className="max-w-lg text-3xl font-semibold leading-tight">One secure place for academic information and AI-powered learning.</blockquote><p className="mt-5 text-slate-400">Built for students, faculty, and administrators.</p></div><p className="text-xs text-slate-500">© 2026 CampusPilot AI</p></div>
      <main className="grid place-items-center px-5 py-12"><form onSubmit={submit} className="w-full max-w-sm"><div className="mb-8"><h1 className="text-3xl font-bold">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1><p className="mt-2 text-sm text-slate-500">{mode === 'login' ? 'Sign in to continue to CampusPilot.' : 'Start with a role-aware campus workspace.'}</p></div>
        {!frontendConfigured && <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm leading-5 text-amber-800"><b>Setup required.</b> Add your Supabase URL and anon key to <code>frontend/.env.local</code>. Backend credentials belong in <code>backend/.env</code>.</div>}
        {mode === 'register' && <label className="mb-4 block text-sm font-medium">Full name<input required value={form.fullName} onChange={(e)=>setForm({...form,fullName:e.target.value})} className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-blue-500"/></label>}
        <label className="mb-4 block text-sm font-medium">Email<input required type="email" value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})} className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-blue-500"/></label>
        <label className="mb-4 block text-sm font-medium">Password<input required type="password" minLength={8} value={form.password} onChange={(e)=>setForm({...form,password:e.target.value})} className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-blue-500"/></label>
        {mode === 'register' && <label className="mb-5 block text-sm font-medium">Role<select value={form.role} onChange={(e)=>setForm({...form,role:e.target.value})} className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-3"><option value="student">Student</option><option value="faculty">Faculty</option><option value="admin">Administrator</option></select></label>}
        {error && <div className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <button disabled={busy} className="h-12 w-full rounded-xl bg-blue-600 font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{busy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        <button type="button" onClick={()=>setMode(mode === 'login'?'register':'login')} className="mt-5 w-full text-sm text-slate-600">{mode === 'login' ? 'New to CampusPilot? Create account' : 'Already have an account? Sign in'}</button>
      </form></main>
    </div>
  );
}
