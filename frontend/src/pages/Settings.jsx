import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function Settings() {
  const { profile } = useAuth();
  const { dark, setDark } = useTheme();

  return (
    <div className="mx-auto max-w-4xl p-4 lg:p-8">
      <p className="text-sm text-slate-500">Preferences</p>
      <h1 className="mt-1 text-2xl font-bold lg:text-3xl">Settings</h1>
      <div className="mt-6 space-y-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Profile</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-slate-500">
              Full name
              <input
                defaultValue={profile?.full_name || ''}
                className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 text-slate-900"
              />
            </label>
            <label className="text-sm text-slate-500">
              Email
              <input
                defaultValue={profile?.email || ''}
                readOnly
                className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 text-slate-500"
              />
            </label>
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Dark appearance</h2>
              <p className="mt-1 text-xs text-slate-500">Use a dark interface theme</p>
            </div>
            <button
              type="button"
              aria-label={dark ? 'Disable dark theme' : 'Enable dark theme'}
              aria-pressed={dark}
              onClick={() => setDark((value) => !value)}
              className={`relative h-7 w-12 rounded-full transition ${dark ? 'bg-blue-600' : 'bg-slate-300'}`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${dark ? 'left-6' : 'left-1'}`} />
            </button>
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Privacy</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            CampusPilot uses authenticated access and role-based permissions. Your profile and academic records are
            available only to authorized systems and users.
          </p>
        </section>
      </div>
    </div>
  );
}
