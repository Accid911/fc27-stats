import { revalidateTag } from 'next/cache';
import { after } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { CACHE_TAG, editionTag } from '@/lib/server-data';
import { fetchWithTimeout } from '@/lib/supabase';

// Called by the admin panel after every save so the public pages show the change straight away.
// Only signed-in admins can trigger it.
export async function POST(request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!url || !key || !token) return Response.json({ ok: false }, { status: 401 });

  const sb = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` }, fetch: fetchWithTimeout },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await sb.rpc('is_admin');
  if (error || data !== true) return Response.json({ ok: false }, { status: 403 });

  // { editionId, current } → only that edition is refreshed; nothing (or { all: true }) → everything
  // (site settings, the editions list, a restored backup).
  let body = {};
  try {
    body = await request.json();
  } catch {}
  const editionId = typeof body.editionId === 'string' && /^[\w-]{1,64}$/.test(body.editionId) ? body.editionId : null;
  if (editionId && !body.all) revalidateTag(editionTag(editionId), { expire: 0 });
  else revalidateTag(CACHE_TAG, { expire: 0 });

  // Refill the homepage cache straight away when the current edition changed, so the next visitor
  // doesn't have to wait for the database.
  if (editionId && !body.all && !body.current) return Response.json({ ok: true });
  after(async () => {
    try {
      await fetch(new URL('/', request.url), { cache: 'no-store', headers: { 'x-cache-warmup': '1' } });
    } catch {}
  });
  return Response.json({ ok: true });
}
