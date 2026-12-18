import { supabase } from './supabase';
const base = import.meta.env.VITE_API_BASE_URL || '/api/v1';

async function requestHeaders(options, accept = 'application/json') {
  const { data: { session } } = await supabase.auth.getSession();
  const isForm = options.body instanceof FormData;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    Accept: accept,
    ...(isForm ? {} : { 'Content-Type': 'application/json' }),
    ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
    ...(timeZone ? { 'X-Timezone': timeZone } : {}),
    ...options.headers,
  };
}

async function parseResponseError(response) {
  const result = await response.json().catch(() => ({}));
  return new Error(result.message || `Request failed (${response.status})`);
}

export async function api(path, options = {}) {
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: await requestHeaders(options),
  });
  if (!response.ok) throw await parseResponseError(response);
  const result = await response.json();
  return result.data;
}

export async function streamApi(path, options = {}, onToken = () => {}) {
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: await requestHeaders(options, 'text/event-stream'),
  });
  if (!response.ok) throw await parseResponseError(response);
  if (!response.body) throw new Error('Streaming is not supported by this browser');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result;
  function consume(event) {
    const eventName = event.split(/\r?\n/).find((line) => line.startsWith('event:'))?.slice(6).trim();
    const payload = event.split(/\r?\n/).filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim()).join('\n');
    if (!payload) return;
    const data = JSON.parse(payload);
    if (eventName === 'token') onToken(data.text || '');
    if (eventName === 'done') result = data;
    if (eventName === 'error') throw new Error(data.message || 'The assistant could not complete this answer');
  }

  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop() || '';
    events.forEach(consume);
    if (done) {
      if (buffer.trim()) consume(buffer);
      break;
    }
  }
  if (!result) throw new Error('The streaming response ended before the answer was saved');
  return result;
}
