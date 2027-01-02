// Supabase returns max 1000 rows per request — page through bigger tables.
// Only the pages that are needed are asked for: a small table is ONE request (it used to be
// four — four pages of every table of every edition at the same moment overloaded the database).
// No exact row counts either (those make the database count every row each time).
// Pass an editionId to only load one Youth Edition.
const PAGE = 1000;
async function page(sb, table, editionId, from, columns = '*') {
  let q = sb.from(table).select(columns);
  if (editionId) q = q.eq('edition_id', editionId);
  const { data, error } = await q.order('id').range(from, from + PAGE - 1);
  if (error) throw new Error(`${table}: ${error.message}`);
  return data || [];
}

export async function fetchAll(sb, table, editionId = null, columns = '*') {
  const out = await page(sb, table, editionId, 0, columns);
  if (out.length < PAGE) return out;
  // a big table: the next pages three at a time, until one comes back short
  for (let from = PAGE; ; from += 3 * PAGE) {
    const batch = await Promise.all([0, 1, 2].map((k) => page(sb, table, editionId, from + k * PAGE, columns)));
    for (const b of batch) out.push(...b);
    if (batch.some((b) => b.length < PAGE)) return out;
  }
}

// One block of up to CHUNK rows starting at row `from`: its first page, and the other three only
// when the first one is full. (count is never known here; the caller asks for the next block
// when this one is full.)
export const CHUNK = 4000;
export async function fetchChunk(sb, table, editionId, from) {
  const first = await page(sb, table, editionId, from);
  if (first.length < PAGE) return { rows: first, count: null };
  const rest = await Promise.all([1, 2, 3].map((k) => page(sb, table, editionId, from + k * PAGE)));
  return { rows: first.concat(...rest), count: null };
}

export const OPTIONAL = new Set(['player_moves', 'scouting', 'player_overalls']);

export const TABLES = ['seasons', 'standings', 'players', 'player_moves', 'matches', 'match_players', 'trophies', 'scouting', 'player_overalls'];

// All editions the current user may see, or null when the editions table doesn't exist yet (migration 007 not run).
export async function fetchEditions(sb) {
  const { data, error } = await sb.from('editions').select('*').order('number');
  if (error) {
    if (/does not exist|schema cache|Could not find/i.test(error.message)) return null;
    throw new Error(`editions: ${error.message}`);
  }
  return data;
}

export async function fetchEverything(sb) {
  const settingsRes = await sb.from('settings').select('*').eq('id', 1).maybeSingle();
  if (settingsRes.error) throw new Error(settingsRes.error.message);
  const out = { settings: settingsRes.data || { id: 1, club_name: 'Leicester City' }, editions: await fetchEditions(sb) };
  await Promise.all(
    TABLES.map(async (t) => {
      try {
        out[t] = await fetchAll(sb, t);
      } catch (err) {
        // Newer tables may not exist yet if a migration hasn't been run — don't break the whole site.
        if (OPTIONAL.has(t)) {
          out[t] = [];
          out.missing = [...(out.missing || []), t];
        } else throw err;
      }
    })
  );
  return out;
}

/* ── Admin: load one edition at a time (the admin used to download every edition on every open and save) ── */

async function fetchSettings(sb) {
  const res = await sb.from('settings').select('*').eq('id', 1).maybeSingle();
  if (res.error) throw new Error(res.error.message);
  return res.data || { id: 1, club_name: 'Leicester City' };
}

// Site settings + the editions list (two tiny requests).
export async function fetchMeta(sb) {
  const [settings, editions] = await Promise.all([fetchSettings(sb), fetchEditions(sb)]);
  return { settings, editions };
}

// Every table of one edition (or just the ones listed), all at the same time.
export async function fetchEdition(sb, editionId, tables = TABLES) {
  const out = {};
  await Promise.all(
    tables.filter((t) => TABLES.includes(t)).map(async (t) => {
      try {
        out[t] = await fetchAll(sb, t, editionId);
      } catch (err) {
        if (OPTIONAL.has(t)) {
          out[t] = [];
          out.missing = [...(out.missing || []), t];
        } else throw err;
      }
    })
  );
  return out;
}

// Seasons / players / matches per edition, for the Editions tab (only the edition column is downloaded).
export async function fetchEditionCounts(sb) {
  const out = {};
  await Promise.all(
    ['seasons', 'players', 'matches'].map(async (t) => {
      const rows = await fetchAll(sb, t, null, 'id,edition_id');
      for (const r of rows) ((out[r.edition_id] ||= { seasons: 0, players: 0, matches: 0 })[t] += 1);
    })
  );
  return out;
}

// The edition a player belongs to (for /admin?player=<id>).
export async function fetchPlayerEdition(sb, playerId) {
  const { data } = await sb.from('players').select('edition_id').eq('id', playerId).maybeSingle();
  return data?.edition_id || null;
}
