import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadProfile(userId) {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    setProfile(data);
    setLoading(false);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) loadProfile(data.session.user.id); else setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) loadProfile(nextSession.user.id); else { setProfile(null); setLoading(false); }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const value = {
    supabase, session, profile, loading,
    login: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    register: async ({ email, password, fullName, role }) => {
      const base = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api/v1';
      const response = await fetch(`${base}/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, fullName, role }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      return supabase.auth.signInWithPassword({ email, password });
    },
    logout: () => supabase.auth.signOut(),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
