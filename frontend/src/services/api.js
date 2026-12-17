import { supabase } from './supabase';
const base = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api/v1';

export async function api(path, options = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  const isForm = options.body instanceof FormData;
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
      ...options.headers,
    },
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Request failed');
  return result.data;
}
