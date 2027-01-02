'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSupabase, demoAllowed, connectionMessage } from '@/lib/supabase';
import { makeApi } from '@/lib/admin-api';
import { seasonLabel } from '@/lib/data';
import { COUNTRIES, CUPS, CURRENCIES, LEAGUES } from '@/lib/constants';
import CrudSection, { Field } from './CrudSection';
import MatchEditor from './MatchEditor';
import SeasonEditor from './SeasonEditor';
import { CREATOR, DEFAULT_TAGLINE } from '@/lib/site';
import PlayersAdmin from './PlayersAdmin';
import BackupPanel, { readLastBackup, daysAgo } from './BackupPanel';
import EditionsAdmin from './EditionsAdmin';
import { editionSettings, editionLabel } from '@/lib/editions';
import { setAdminCookie, clearAdminCookie } from '@/lib/admin-cookie';

const TABS = ['Matches', 'Players', 'Seasons', 'Scouting', 'Other trophies', 'Editions', 'Backup', 'Site settings'];
const EDITION_KEY = 'fc27-admin-edition';
const ACCESS_KEY = 'fc27-admin-ok'; // sessionStorage: this signed-in user was already confirmed as admin in this tab

// Gives up on a promise after `ms` (the database or the login service not answering).
function withTimeout(promise, ms, what) {
  let t;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(t)), // works for query builders too (they are only "thenable")
    new Promise((_, reject) => {
      t = setTimeout(() => reject(new Error(`${what} took too long`)), ms);
    }),
  ]);
}
const niceError = (err) => connectionMessage(err?.message) || err?.message || String(err);

export default function AdminApp() {
  const sb = getSupabase();
  const [session, setSession] = useState(undefined); // undefined = loading
  const [sessionError, setSessionError] = useState('');
  // access: 'checking' | 'ok' | 'denied' | 'error'
  const [access, setAccess] = useState('checking');
  const [accessError, setAccessError] = useState('');
  const api = useMemo(() => makeApi(sb), [sb]);

  useEffect(() => {
    if (!sb) return setSession(null);
    withTimeout(sb.auth.getSession(), 20000, 'Signing in')
      .then(({ data }) => setSession(data.session))
      .catch((err) => setSessionError(niceError(err)));
    const { data } = sb.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (s) setSessionError('');
    });
    return () => data.subscription.unsubscribe();
  }, [sb]);

  // Keep the archive-access cookie in sync with the login (tokens refresh every hour).
  useEffect(() => {
    if (!sb || session === undefined) return;
    if (session?.access_token) setAdminCookie(session.access_token);
    else clearAdminCookie();
  }, [sb, session]);

  // Is this user an admin? Asked once per user (not again at every hourly token refresh).
  // Already confirmed in this tab → the admin opens straight away and is re-checked quietly.
  const userId = session?.user?.id || null;
  const checkAccess = useCallback(
    async (quiet = false) => {
      if (!sb || !userId) return;
      if (!quiet) {
        setAccess('checking');
        setAccessError('');
      }
      try {
        const { data, error } = await withTimeout(sb.rpc('is_admin'), 20000, 'Checking access');
        if (error) throw new Error(error.message);
        const ok = data === true;
        setAccess(ok ? 'ok' : 'denied');
        try {
          if (ok) sessionStorage.setItem(ACCESS_KEY, userId);
          else sessionStorage.removeItem(ACCESS_KEY);
        } catch {}
      } catch (err) {
        if (!quiet) {
          setAccess('error');
          setAccessError(niceError(err));
        }
      }
    },
    [sb, userId]
  );
  useEffect(() => {
    if (!userId) return;
    let known = false;
    try {
      known = sessionStorage.getItem(ACCESS_KEY) === userId;
    } catch {}
    if (known) {
      setAccess('ok');
      checkAccess(true);
    } else checkAccess();
  }, [userId, checkAccess]);

  if (!sb && !demoAllowed) {
    return <div className="error">The database isn’t connected — check the Supabase environment variables on Vercel, then redeploy.</div>;
  }
  if (!sb) return <Dashboard api={api} />;
  if (sessionError && session === undefined) {
    return <ProblemCard title="Couldn’t load your login" message={sessionError} onRetry={() => window.location.reload()} />;
  }
  if (session === undefined) return <p className="muted">Loading…</p>;
  if (!session) return <Login sb={sb} />;
  if (access === 'checking') return <p className="muted">Checking access…</p>;
  if (access === 'error') {
    return <ProblemCard title="Couldn’t check your access" message={accessError} onRetry={() => checkAccess()} onSignOut={() => sb.auth.signOut()} />;
  }
  if (access === 'denied') {
    return (
      <div className="card" style={{ maxWidth: 480 }}>
        <h2>No edit access</h2>
        <p className="muted">
          You’re signed in as <b>{session.user.email}</b>, but this email isn’t in the <code>admins</code> table.
        </p>
        <button className="btn secondary" onClick={() => sb.auth.signOut()}>Sign out</button>
      </div>
    );
  }
  return <Dashboard api={api} email={session.user.email} onSignOut={() => sb.auth.signOut()} />;
}

function ProblemCard({ title, message, onRetry, onSignOut }) {
  return (
    <div className="card" style={{ maxWidth: 520 }}>
      <h2>{title}</h2>
      <p className="muted">{message}</p>
      <p className="muted" style={{ fontSize: 13 }}>
        If this keeps happening, check in the Supabase dashboard that the project isn’t paused or restarting.
      </p>
      <div className="row">
        <button className="btn" onClick={onRetry}>Try again</button>
        {onSignOut && <button className="btn secondary" onClick={onSignOut}>Sign out</button>}
      </div>
    </div>
  );
}

function Login({ sb }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { error } = await withTimeout(sb.auth.signInWithPassword({ email, password }), 20000, 'Signing in');
      if (error) setError(connectionMessage(error.message) || error.message);
    } catch (err) {
      setError(niceError(err));
    }
    setBusy(false);
  }

  return (
    <form className="card" style={{ maxWidth: 400, margin: '40px auto' }} onSubmit={submit}>
      <div className="eyebrow">Admin</div>
      <h2>Sign in</h2>
      <div className="grid" style={{ gap: 12 }}>
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
        {error && <div className="error">{error}</div>}
        <button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </div>
    </form>
  );
}

function Dashboard({ api, email, onSignOut }) {
  // The admin loads the settings + editions list, then only the edition you're working on.
  // (It used to download every edition on every open and after every save — slow once editions filled up.)
  const [meta, setMeta] = useState(null); // { settings, editions } — editions null = before migration 007
  const [byEdition, setByEdition] = useState({}); // editionId → that edition's tables
  const [single, setSingle] = useState(null); // before migration 007: the whole (single) career
  const [editionId, setEditionId] = useState('');
  const editions = meta?.editions || null;

  // Pick the edition you were working on last time, otherwise the current one (Leicester).
  useEffect(() => {
    if (!editions?.length || editions.some((e) => e.id === editionId)) return;
    let saved = '';
    try {
      saved = localStorage.getItem(EDITION_KEY) || '';
    } catch {}
    const pick = editions.find((e) => e.id === saved) || editions.find((e) => e.is_current) || editions[editions.length - 1];
    setEditionId(pick.id);
  }, [editions, editionId]);
  function chooseEdition(id) {
    setEditionId(id);
    try {
      localStorage.setItem(EDITION_KEY, id);
    } catch {}
  }
  const edition = editions?.find((e) => e.id === editionId) || null;
  useEffect(() => api.setEdition?.(edition), [api, edition]);

  const [error, setError] = useState('');
  const [tab, setTab] = useState(TABS[0]);
  const [seasonId, setSeasonId] = useState('');
  const [backupAge, setBackupAge] = useState(0);
  useEffect(() => setBackupAge(daysAgo(readLastBackup())), [tab]);

  const loadSingle = useCallback(async () => {
    const all = await api.loadAll();
    setSingle(all);
    setMeta({ settings: all.settings, editions: null });
  }, [api]);
  const loadEdition = useCallback(
    async (id, tables) => {
      const d = await api.loadEdition(id, tables);
      // only the tables that were reloaded are replaced
      setByEdition((m) => ({ ...m, [id]: tables && m[id] ? { ...m[id], ...d, missing: d.missing || m[id].missing } : d }));
    },
    [api]
  );

  // First: settings + the list of editions
  useEffect(() => {
    let stop = false;
    (async () => {
      try {
        const m = await api.loadMeta();
        if (stop) return;
        if (!m.editions) await loadSingle();
        else setMeta(m);
      } catch (err) {
        if (!stop) setError(niceError(err));
      }
    })();
    return () => {
      stop = true;
    };
  }, [api, loadSingle]);

  // Then the chosen edition (an edition opened before shows straight away and refreshes in the background)
  useEffect(() => {
    if (!editionId) return;
    loadEdition(editionId).catch((err) => setError(niceError(err)));
  }, [editionId, loadEdition]);

  // After a save: reload only what that save changed (e.g. a match → its match + line-up tables),
  // in this edition only. Unknown changes → the whole edition + the small settings/editions list.
  const hasEditions = !!editions;
  const reload = useCallback(async () => {
    const changed = api.takeChanged?.() || null;
    try {
      if (!hasEditions) await loadSingle();
      else {
        const needMeta = !changed || changed.some((t) => t === 'settings' || t === 'editions');
        const tables = changed ? changed.filter((t) => t !== 'settings' && t !== 'editions') : null;
        const [m] = await Promise.all([
          needMeta ? api.loadMeta() : null,
          editionId && (!tables || tables.length) ? loadEdition(editionId, tables || undefined) : null,
        ]);
        if (m) setMeta(m);
      }
      setError('');
    } catch (err) {
      setError(niceError(err));
    }
  }, [api, hasEditions, editionId, loadEdition, loadSingle]);

  // /admin?player=<id> (the "Edit" link on a player page): open that player in the right edition.
  const [openPlayerId, setOpenPlayerId] = useState(null);
  const playerLinkDone = useRef(false);
  useEffect(() => {
    if (!meta || playerLinkDone.current) return;
    playerLinkDone.current = true;
    let id = '';
    try {
      id = new URLSearchParams(window.location.search).get('player') || '';
      if (id) window.history.replaceState(null, '', window.location.pathname);
    } catch {}
    if (!id) return;
    (async () => {
      const ed = meta.editions ? await api.playerEdition(id).catch(() => null) : null;
      if (ed && meta.editions.some((e) => e.id === ed)) chooseEdition(ed);
      if (ed || !meta.editions) {
        setOpenPlayerId(id);
        setTab('Players');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta]);

  // Everything below works on the chosen edition only.
  const data = useMemo(() => {
    if (!meta) return null;
    if (!meta.editions) return single;
    const d = byEdition[editionId];
    if (!d || !edition) return null;
    const settings = edition.is_current ? meta.settings : editionSettings(meta.settings, edition);
    return { ...d, settings, editions: meta.editions };
  }, [meta, single, byEdition, editionId, edition]);

  const seasons = useMemo(() => (data ? [...data.seasons].sort((a, b) => b.number - a.number) : []), [data]);
  useEffect(() => {
    if (seasons.some((s) => s.id === seasonId)) return;
    setSeasonId(seasons[0]?.id || ''); // e.g. after switching to an edition without seasons
  }, [seasons, seasonId]);

  if (error && !data) {
    return (
      <div className="error">
        Couldn’t load data: {error}
        {/does not exist|schema cache/.test(error) && (
          <p style={{ marginBottom: 0 }}>
            Looks like the database hasn’t been upgraded yet — run the files in <code>supabase/migrations/</code> you haven’t run yet (002, then 003) in the Supabase SQL Editor.
          </p>
        )}
      </div>
    );
  }
  if (!data || (editions?.length && !edition)) return <p className="muted">Loading…</p>;

  const seasonOptions = seasons.map((s) => ({ value: s.id, label: seasonLabel(s) }));
  const seasonName = (id) => seasonLabel(data.seasons.find((s) => s.id === id));
  const needsSeason = ['Matches', 'Scouting', 'Other trophies'].includes(tab);

  return (
    <>
      {api.demo && (
        <div className="notice">
          Demo mode — Supabase isn’t connected, so changes here only last until you refresh. See README to connect.
        </div>
      )}
      {data.missing?.includes('player_moves') ? (
        <div className="notice">
          The database needs an upgrade for transfers &amp; cups — run <code>supabase/migrations/003-transfers-cups.sql</code> in the Supabase SQL Editor.
        </div>
      ) : data.missing?.length > 0 ? (
        <div className="notice">
          The database needs an upgrade for scouting, substitutions, loan lengths and overall ratings — run{' '}
          <code>supabase/migrations/011-scouting-subs-overall.sql</code> in the Supabase SQL Editor.
        </div>
      ) : null}
      <div className="row" style={{ marginBottom: 20 }}>
        <div>
          <div className="eyebrow">Admin</div>
          <h1 style={{ fontSize: 36 }}>Manage the career</h1>
        </div>
        <span className="spacer" />
        {email && <span className="muted">{email}</span>}
        {onSignOut && <button className="btn secondary small" onClick={onSignOut}>Sign out</button>}
      </div>

      {editions?.length > 0 && (
        <div className={`edition-picker ${edition && !edition.is_current ? 'archive' : ''}`}>
          <label>
            Editing
            <select value={editionId} onChange={(e) => chooseEdition(e.target.value)}>
              {[...editions].reverse().map((e) => (
                <option key={e.id} value={e.id}>
                  {editionLabel(e)}{e.is_current ? ' (current — public site)' : e.is_public ? '' : ' 🔒'}
                </option>
              ))}
            </select>
          </label>
          <a className="btn secondary small" href={edition?.is_current ? '/' : `/editions/${edition?.number}`} target="_blank" rel="noreferrer">
            View pages ↗
          </a>
          <a className="btn secondary small" href="/editions" target="_blank" rel="noreferrer">Archive ↗</a>
          {edition && !edition.is_current && (
            <span className="muted" style={{ fontSize: 13 }}>
              {edition.is_public ? 'Public edition.' : 'Hidden — only admins can see these pages.'}
            </span>
          )}
        </div>
      )}

      <div className="tabs">
        {TABS.filter((t) => t !== 'Editions' || editions).map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => { setOpenPlayerId(null); setTab(t); }}>{t}</button>
        ))}
      </div>

      {!api.demo && tab !== 'Backup' && (backupAge == null || backupAge > 14) && (
        <div className="notice">
          {backupAge == null ? 'No backup downloaded on this computer yet.' : `Last backup was ${backupAge} days ago.`}{' '}
          <button className="linkish" onClick={() => setTab('Backup')}>Download one now</button> — it takes a second.
        </div>
      )}

      {needsSeason &&
        (seasons.length === 0 ? (
          <div className="notice">
            Create a season first in the{' '}
            <button className="linkish" onClick={() => setTab('Seasons')}>Seasons</button> tab.
          </div>
        ) : (
          <div className="row" style={{ marginBottom: 16 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              Season
              <select value={seasonId} onChange={(e) => setSeasonId(e.target.value)} style={{ width: 'auto' }}>
                {seasonOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          </div>
        ))}

      {tab === 'Matches' && seasonId && (
        data.players.length === 0 ? (
          <div className="notice">
            Add some players first in the{' '}
            <button className="linkish" onClick={() => setTab('Players')}>Players</button> tab.
          </div>
        ) : (
          <MatchEditor key={seasonId} data={data} seasonId={seasonId} api={api} onChanged={reload} />
        )
      )}

      {tab === 'Players' && <PlayersAdmin key={`${editionId}-${openPlayerId || ''}`} data={data} api={api} onChanged={reload} edition={edition} openPlayerId={openPlayerId} />}

      {tab === 'Seasons' && <SeasonEditor key={editionId} data={data} api={api} onChanged={reload} edition={edition} />}

      {tab === 'Scouting' && seasonId && (
        <p className="muted" style={{ marginTop: -4 }}>
          Every few in-game months the viewers pick a country to scout. Players found on a trip can be linked to it in the{' '}
          <button className="linkish" onClick={() => setTab('Players')}>Players</button> tab (“Found when scouting”).
        </p>
      )}
      {tab === 'Scouting' && seasonId && (
        <CrudSection
          key={`sc-${seasonId}`}
          title="Scouting trips"
          itemName="scouting trip"
          table="scouting"
          api={api}
          onChanged={reload}
          defaults={{ season_id: seasonId }}
          rows={(data.scouting || [])
            .filter((r) => r.season_id === seasonId)
            .sort((a, b) => (a.episode ?? 1e9) - (b.episode ?? 1e9) || String(a.created_at || '').localeCompare(String(b.created_at || '')))}
          deleteWarning="Players found on this trip stay, they just lose the link. "
          fields={[
            { key: 'season_id', label: 'Season', type: 'select', options: seasonOptions, required: true },
            { key: 'country', label: 'Country scouted', required: true, suggestions: COUNTRIES },
            { key: 'suggested_by', label: 'Suggested by', placeholder: 'viewer name, e.g. @username' },
            { key: 'episode', label: 'Episode', type: 'number', min: 1, max: 9999, placeholder: 'optional' },
            { key: 'notes', label: 'Notes', placeholder: 'optional', wide: true },
          ]}
          columns={[
            { key: 'country', label: 'Country' },
            { key: 'suggested_by', label: 'Suggested by' },
            { key: 'episode', label: 'Episode' },
            { key: 'found', label: 'Players found', render: (r) => data.players.filter((p) => p.scouting_id === r.id).map((p) => p.name).join(', ') || '—' },
          ]}
        />
      )}

      {tab === 'Other trophies' && seasonId && (
        <p className="muted" style={{ marginTop: -4 }}>
          League titles and cup wins are added automatically (league table and cup results in the <b>Seasons</b> tab).
          Use this only for anything else, like a pre-season tournament.
        </p>
      )}
      {tab === 'Other trophies' && seasonId && (
        <CrudSection
          key={`t-${seasonId}`}
          title="Other trophies"
          itemName="trophy"
          table="trophies"
          api={api}
          onChanged={reload}
          defaults={{ season_id: seasonId }}
          rows={data.trophies.filter((t) => t.season_id === seasonId)}
          fields={[
            { key: 'season_id', label: 'Season', type: 'select', options: seasonOptions, required: true },
            { key: 'name', label: 'Trophy', required: true, suggestions: [...LEAGUES, ...CUPS] },
          ]}
          columns={[
            { key: 'name', label: 'Trophy' },
            { key: 'season_id', label: 'Season', render: (t) => seasonName(t.season_id) },
          ]}
        />
      )}

      {tab === 'Backup' && <BackupPanel api={api} onChanged={reload} edition={edition} />}

      {tab === 'Editions' && editions && <EditionsAdmin editions={editions} api={api} onChanged={reload} onPick={(id) => { chooseEdition(id); setTab('Matches'); }} />}

      {tab === 'Site settings' && <SettingsForm api={api} settings={data.settings} onChanged={reload} />}
    </>
  );
}

function SettingsForm({ api, settings, onChanged }) {
  const fields = [
    { key: 'club_name', label: 'Club name', required: true },
    { key: 'creator_name', label: 'Creator / channel name', placeholder: CREATOR.name },
    { key: 'currency', label: 'Currency for transfer fees', type: 'select', required: true, options: CURRENCIES.map((c) => ({ value: c, label: c })) },
    { key: 'youtube_url', label: 'YouTube playlist or channel URL (empty = SparringDK channel)', type: 'url', wide: true, placeholder: CREATOR.channel },
    { key: 'tagline', label: 'Tagline on the homepage (empty = default text)', type: 'textarea', wide: true, placeholder: DEFAULT_TAGLINE },
  ];
  const [form, setForm] = useState(() => Object.fromEntries(fields.map((f) => [f.key, settings?.[f.key] ?? (f.key === 'currency' ? '£' : '')])));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const row = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : v]));
      await api.saveSettings(row);
      await onChanged();
      setMsg('Saved ✓');
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="form-grid">
        {fields.map((f) => (
          <Field key={f.key} field={f} value={form[f.key]} onChange={(v) => setForm((s) => ({ ...s, [f.key]: v }))} />
        ))}
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
        {msg && <span className="muted">{msg}</span>}
      </div>
    </form>
  );
}
