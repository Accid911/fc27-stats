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
// hanging forever — that is what left the admin stuck on "Checking access…", and what made a
// Vercel build fail when the database didn't answer. On the server (pages, builds) the limit is
// shorter so a page still renders (without fresh data) well within Vercel's 60-second build limit.
export const REQUEST_TIMEOUT_MS = typeof window === 'undefined' ? 12000 : 25000;
// At most this many requests to the database at the same time (per server instance / browser tab).
// The rest wait their turn instead of all hitting the small free database at once.
const MAX_CONCURRENT = 6;
let active = 0;
const waiting = [];
const acquire = () =>
  new Promise((resolve) => {
    if (active < MAX_CONCURRENT) {
      active++;
      resolve();
    } else waiting.push(resolve);
  });
const release = () => {
  const next = waiting.shift();
  if (next) next();
  else active--;
};

export async function fetchWithTimeout(input, init = {}) {
  await acquire();
  try {
    return await timedFetch(input, init);
  } finally {
    release();
  }
}

function timedFetch(input, init = {}) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const signal = ctl && init.signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([init.signal, ctl.signal]) : init.signal || ctl?.signal;
  // A timer of our own (not just an abort signal): some fetch wrappers ignore the signal.
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      ctl?.abort();
      // named AbortError so the database client doesn't retry it 3 more times (that made a
      // 12-second limit take almost a minute)
      reject(Object.assign(new Error('The request timed out'), { name: 'AbortError' }));
    }, REQUEST_TIMEOUT_MS);
    fetch(input, { ...init, signal }).then(
      (res) => {
        clearTimeout(t);
        resolve(res);
      },
      (err) => {
        clearTimeout(t);
        reject(err);
      }
    );
  });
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
