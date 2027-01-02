import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key);

// Demo data is only for trying the site on your own computer. On Vercel (live or preview)
// a missing database connection shows an error instead of fake stats.
export const demoAllowed = !(process.env.VERCEL || process.env.NEXT_PUBLIC_VERCEL_ENV);

// Every request to the database (and the login service) gives up after this long instead of
// hanging forever — that is what left the admin stuck on "Checking access…".
export const REQUEST_TIMEOUT_MS = 25000;
export function fetchWithTimeout(input, init = {}) {
  if (typeof AbortSignal === 'undefined' || typeof AbortSignal.timeout !== 'function') return fetch(input, init);
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = init.signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([init.signal, timeout]) : init.signal || timeout;
  return fetch(input, { ...init, signal });
}

let client = null;
export function getSupabase() {
  if (!isConfigured) return null;
  if (!client) client = createClient(url, key, { global: { fetch: fetchWithTimeout } });
  return client;
}

// "The operation timed out" / "Failed to fetch" → something a person understands
export function connectionMessage(msg) {
  const m = String(msg || '');
  if (/timed? ?out|TimeoutError|aborted|took too long/i.test(m)) return 'The database didn’t answer in time. Check your internet connection and try again.';
  if (/Failed to fetch|NetworkError|Load failed|fetch failed/i.test(m)) return 'Couldn’t reach the database. Check your internet connection and try again.';
  return null;
}
