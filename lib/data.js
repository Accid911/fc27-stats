import { playoffFor } from './constants';

/* ───────────────────────── helpers ───────────────────────── */

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Is this league-table team "our" club? Tolerant of FC/AFC and short names ("Leicester" ↔ "Leicester City FC").
export function isClub(team, clubName = 'Leicester City') {
  const strip = (s) => norm(String(s || '').replace(/\b(a?fc|cf)\b/gi, ''));
  const t = strip(team);
  const c = strip(clubName);
  if (!t || !c) return false;
  return t === c || (t.length >= 5 && c.length >= 5 && (t.includes(c) || c.includes(t)));
}

export function ordinal(n) {
  if (n == null) return '—';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export const seasonLabel = (s) => (s ? `Season ${s.number}` : '—');

// A penalty shoot-out decides a drawn cup match: counts as a W or L.
export function isShootout(m) {
  return m.pens_for != null && m.pens_against != null && Number(m.goals_for) === Number(m.goals_against);
}

export function matchResult(m) {
  const gf = Number(m.goals_for);
  const ga = Number(m.goals_against);
  if (gf > ga) return 'W';
  if (gf < ga) return 'L';
  if (isShootout(m)) return Number(m.pens_for) > Number(m.pens_against) ? 'W' : 'L';
  return 'D';
}

// Home team first: "Luton 1 – 2 Leicester" when Leicester play away.
export function fixture(m, clubName = 'Leicester City') {
  const away = m.venue === 'A';
  const club = { name: clubName, goals: m.goals_for, pens: m.pens_for, club: true };
  const opp = { name: m.opponent, goals: m.goals_against, pens: m.pens_against, club: false };
  const [home, visitor] = away ? [opp, club] : [club, opp];
  return { home, away: visitor, pens: isShootout(m) };
}

export function scoreText(m) {
  const f = fixture(m);
  return `${f.home.goals}–${f.away.goals}${f.pens ? ` (${f.home.pens}–${f.away.pens} pens)` : ''}`;
}

// "Luton 1–2 Leicester City (pens 4–3)" as plain text
export function fixtureText(m, clubName) {
  const f = fixture(m, clubName);
  return `${f.home.name} ${f.home.goals}–${f.away.goals} ${f.away.name}${f.pens ? ` (${f.home.pens}–${f.away.pens} pens)` : ''}`;
}

const round1 = (x) => Math.round(x * 10) / 10;

export const POSITION_GROUPS = {
  GK: 'Goalkeepers',
  DEF: 'Defenders',
  MID: 'Midfielders',
  ATT: 'Attackers',
};
export function positionGroup(pos) {
  const p = String(pos || '').toUpperCase();
  if (p === 'GK') return 'GK';
  if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p)) return 'DEF';
  if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p)) return 'MID';
  if (['LW', 'RW', 'CF', 'ST'].includes(p)) return 'ATT';
  return null;
}

/* ───────────────────────── model ───────────────────────── */

// Joins everything once and derives what the pages need.
export function buildModel(data) {
  const clubName = data.settings?.club_name || 'Leicester City';
  const seasons = [...data.seasons].sort((a, b) => a.number - b.number);
  const seasonById = Object.fromEntries(seasons.map((s) => [s.id, s]));
  const playerById = Object.fromEntries(data.players.map((p) => [p.id, p]));

  const lineups = {};
  for (const r of data.match_players) (lineups[r.match_id] ||= []).push(r);

  // Chronological: by season number, then by date (if given), then by entry order.
  const matches = data.matches
    .filter((m) => seasonById[m.season_id])
    .map((m) => ({
      ...m,
      season: seasonById[m.season_id],
      result: matchResult(m),
      lineup: (lineups[m.id] || []).filter((r) => playerById[r.player_id]),
    }))
    .sort(
      (a, b) =>
        a.season.number - b.season.number ||
        String(a.played_on || '').localeCompare(String(b.played_on || '')) ||
        String(a.created_at || '').localeCompare(String(b.created_at || '')) ||
        String(a.id).localeCompare(String(b.id))
    );

  // Transfers & loans, chronological. A player's status = their latest move.
  const moves = (data.player_moves || [])
    .filter((mv) => playerById[mv.player_id])
    .map((mv) => ({ ...mv, season: seasonById[mv.season_id] || null, player: playerById[mv.player_id] }))
    .sort(
      (a, b) =>
        (a.season?.number ?? 0) - (b.season?.number ?? 0) ||
        String(a.moved_on || '').localeCompare(String(b.moved_on || '')) ||
        String(a.created_at || '').localeCompare(String(b.created_at || '')) ||
        String(a.id).localeCompare(String(b.id))
    );
  const statusById = {};
  for (const p of data.players) statusById[p.id] = { status: 'squad', move: null };
  const left = {};
  for (const mv of moves) {
    statusById[mv.player_id] = { status: MOVE_STATUS[mv.type], move: mv };
    // a purchase after he'd been sold or released = buying back one of our former players
    if (mv.type === 'bought' && left[mv.player_id]) mv.back = true;
    if (mv.type === 'sold' || mv.type === 'released') left[mv.player_id] = true;
  }

  // Season a player joined: set in admin, otherwise the season of his first appearance.
  const joinedById = {};
  for (const p of data.players) {
    const set = seasonById[p.joined_season_id];
    if (set) joinedById[p.id] = { season: set, guessed: false };
  }
  for (const m of matches) {
    for (const r of m.lineup) if (!joinedById[r.player_id]) joinedById[r.player_id] = { season: m.season, guessed: true };
  }

  // Scouting trips (viewers pick the country), in order
  const scouting = (data.scouting || [])
    .filter((sc) => seasonById[sc.season_id])
    .map((sc) => ({ ...sc, season: seasonById[sc.season_id] }))
    .sort(
      (a, b) =>
        a.season.number - b.season.number ||
        (a.episode ?? 1e9) - (b.episode ?? 1e9) ||
        String(a.created_at || '').localeCompare(String(b.created_at || '')) ||
        String(a.id).localeCompare(String(b.id))
    );
  const scoutingById = Object.fromEntries(scouting.map((sc) => [sc.id, sc]));

  // Overall rating history per player, oldest first
  const overallsByPlayer = {};
  for (const o of data.player_overalls || []) {
    if (!playerById[o.player_id]) continue;
    (overallsByPlayer[o.player_id] ||= []).push({ ...o, ovr: Number(o.ovr), season: seasonById[o.season_id] || null });
  }
  for (const list of Object.values(overallsByPlayer)) list.sort(overallOrder);

  return {
    data, clubName, currency: data.settings?.currency || '£', seasons, seasonById, playerById, matches, moves, statusById, joinedById,
    scouting, scoutingById, overallsByPlayer,
  };
}

/* ───────────────────────── overall rating ───────────────────────── */

export const OVR_MOMENTS = [
  { value: 'signed', label: 'When signed' },
  { value: 'start', label: 'Start of season' },
  { value: 'during', label: 'During the season' },
  { value: 'end', label: 'End of season' },
];
const MOMENT_RANK = { signed: 0, start: 1, during: 2, end: 3 };
export const momentLabel = (m) => OVR_MOMENTS.find((x) => x.value === m)?.label || m;
export const momentShort = (m) => ({ signed: 'Signed', start: 'Start', during: 'Mid', end: 'End' })[m] || m;

// Season → moment (signed, start, during, end) → episode → entry order
export function overallOrder(a, b) {
  return (
    (a.season?.number ?? 0) - (b.season?.number ?? 0) ||
    (MOMENT_RANK[a.moment] ?? 2) - (MOMENT_RANK[b.moment] ?? 2) ||
    (a.episode ?? 0) - (b.episode ?? 0) ||
    String(a.created_at || '').localeCompare(String(b.created_at || '')) ||
    String(a.id).localeCompare(String(b.id))
  );
}

// { first, latest, growth, history } — null when nothing was entered
export function overallSummary(model, playerId) {
  const h = model.overallsByPlayer[playerId];
  if (!h?.length) return null;
  const first = h[0];
  const latest = h[h.length - 1];
  const peak = Math.max(...h.map((o) => o.ovr));
  return { history: h, first, latest, peak, growth: latest.ovr - first.ovr };
}

// Biggest rise from the first to the latest overall entered
export function overallImprovers(model, n = 5) {
  return model.data.players
    .map((p) => ({ player: p, sum: overallSummary(model, p.id) }))
    .filter((x) => x.sum && x.sum.history.length > 1 && x.sum.growth > 0)
    .sort((a, b) => b.sum.growth - a.sum.growth || b.sum.latest.ovr - a.sum.latest.ovr)
    .slice(0, n);
}

// Average of every player's latest overall in each season (players with an entry that season)
export function squadOverallBySeason(model) {
  return model.seasons
    .map((s) => {
      const vals = [];
      for (const list of Object.values(model.overallsByPlayer)) {
        const inSeason = list.filter((o) => o.season_id === s.id);
        if (inSeason.length) vals.push(inSeason[inSeason.length - 1].ovr);
      }
      return { season: s, players: vals.length, avg: vals.length ? round1(vals.reduce((a, b) => a + b, 0) / vals.length) : null };
    })
    .filter((x) => x.avg != null);
}

/* ───────────────────────── substitutions ───────────────────────── */

// For one match: starters, subs (with who they replaced) and the minute each starter went off.
// For one match: who came on (substitutes) and who came off. known = any substitution entered.
export const cameOn = (r) => r.started === false;
export const cameOff = (r) => r.came_off === true;
export function matchSubs(match) {
  const known = match.lineup.some((r) => cameOn(r) || cameOff(r));
  if (!known) return { known: false, starters: [], subs: [] };
  const starters = match.lineup.filter((r) => !cameOn(r));
  const subs = match.lineup.filter(cameOn).sort((a, b) => (a.minute_on ?? 999) - (b.minute_on ?? 999));
  return { known: true, starters, subs };
}

/* ───────────────────────── squad status & money ───────────────────────── */

const MOVE_STATUS = { sold: 'sold', loan: 'loan', loan_return: 'squad', released: 'released', bought: 'squad' };

export const STATUS_LABEL = { squad: 'In squad', loan: 'On loan', sold: 'Sold', released: 'Released' };
export const STATUS_BADGE = { squad: 'green', loan: 'blue', sold: 'gold', released: '' };
export const MOVE_LABEL = { sold: 'Sold', loan: 'Loaned out', loan_return: 'Back from loan', released: 'Released', bought: 'Bought' };
// "Bought back" when we buy one of our former players again
export const moveLabel = (mv) => (mv?.type === 'bought' && mv.back ? 'Bought back' : MOVE_LABEL[mv?.type] || mv?.type);

// How a player came to the club: academy or regen, and whether he was bought back.
// { regen, bought (the regen's purchase), boughtBack (latest buy-back move) }
export function playerOrigin(model, playerId) {
  const p = model.playerById[playerId];
  const mine = model.moves.filter((mv) => mv.player_id === playerId && mv.type === 'bought');
  return {
    regen: p?.origin === 'regen',
    bought: p?.origin === 'regen' ? mine.find((mv) => !mv.back) || null : null,
    boughtBack: [...mine].reverse().find((mv) => mv.back) || null,
  };
}

// Spells at the club: [{ from: season|null, to: season|null (null = still here), start: move|null, end: move|null }]
export function playerSpells(model, playerId) {
  const moves = model.moves.filter((mv) => mv.player_id === playerId && ['sold', 'released', 'bought'].includes(mv.type));
  const spells = [];
  let cur = { from: model.joinedById[playerId]?.season || null, start: null };
  let here = true;
  for (const mv of moves) {
    if (mv.type === 'bought') {
      if (!here) cur = { from: mv.season, start: mv };
      else if (!cur.start) cur = { ...cur, start: mv, from: cur.from || mv.season };
      here = true;
    } else if (here) {
      spells.push({ ...cur, to: mv.season, end: mv });
      here = false;
    }
  }
  if (here) spells.push({ ...cur, to: null, end: null });
  return spells;
}

// "In squad", "On loan at Hull City", "Sold to Chelsea"…
export function statusText(st) {
  if (!st) return STATUS_LABEL.squad;
  const club = st.move?.club;
  if (st.status === 'loan') {
    const len = st.move?.loan_length ? ` (${loanLengthLabel(st.move.loan_length).toLowerCase()})` : "";
    return (club ? `On loan at ${club}` : 'On loan') + len;
  }
  if (st.status === 'sold') return club ? `Sold to ${club}` : 'Sold';
  return STATUS_LABEL[st.status];
}

// How long a loan is (migration 011)
export const LOAN_LENGTHS = [
  { value: 'short', label: 'Short loan' },
  { value: '1 year', label: '1-year loan' },
  { value: '2 years', label: '2-year loan' },
];
export const loanLengthLabel = (v) => LOAN_LENGTHS.find((x) => x.value === v)?.label || v || '';

// Only sales have a fee (SparringDK doesn't use loan fees; old loan fees are ignored).
export const moveFee = (mv) => ((mv?.type === 'sold' || mv?.type === 'bought') && mv.fee != null && mv.fee !== '' ? mv.fee : null);

export function formatMoney(amount, currency = '£') {
  if (amount == null || amount === '') return '—';
  const n = Number(amount);
  if (n >= 1e6) return `${currency}${(Math.round(n / 1e5) / 10).toLocaleString('en-GB')}M`;
  if (n >= 1e3) return `${currency}${Math.round(n / 1e3).toLocaleString('en-GB')}K`;
  return `${currency}${n.toLocaleString('en-GB')}`;
}

// "12.5m", "850k", "1,200,000", "£3M" → number
export function parseMoney(text) {
  if (text == null) return null;
  const t = String(text).trim().toLowerCase().replace(/[£€$\s,]/g, '');
  if (!t) return null;
  const m = t.match(/^(\d+(?:\.\d+)?)(k|m|mil|million|bn|b)?$/);
  if (!m) return NaN;
  const mult = { k: 1e3, m: 1e6, mil: 1e6, million: 1e6, b: 1e9, bn: 1e9 }[m[2]] || 1;
  return Math.round(Number(m[1]) * mult);
}

// League + its play-offs (if that league has them) + the cups played.
export function seasonTournaments(season) {
  if (!season) return [];
  return [season.tournament, playoffFor(season.tournament)?.name, ...(season.cups || [])].filter(Boolean);
}

// The season's play-offs: { name, result, label, won, promoted } — null when the club wasn't in them.
export function seasonPlayoff(season, leaguePos = null) {
  const po = playoffFor(season?.tournament);
  const result = po && season.cup_results?.[po.name];
  if (!result) return null;
  const won = result === 'Winner';
  const label = po.results.find((r) => r.value === result)?.label.replace(/^🏆 /, '') || result;
  return { name: po.name, result, label, won, promoted: won && po.promotes(leaguePos) };
}

/* ───────────────────────── team stats ───────────────────────── */

export function teamRecord(matches) {
  const r = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, CS: 0 };
  for (const m of matches) {
    r.P++;
    r[m.result]++;
    r.GF += m.goals_for;
    r.GA += m.goals_against;
    if (m.goals_against === 0) r.CS++;
  }
  r.GD = r.GF - r.GA;
  r.winPct = r.P ? Math.round((r.W / r.P) * 100) : 0;
  r.gpg = r.P ? round1(r.GF / r.P) : 0;
  return r;
}

// Longest runs over chronological matches.
export function streaks(matches) {
  let win = 0, unbeaten = 0, bestWin = 0, bestUnbeaten = 0;
  for (const m of matches) {
    win = m.result === 'W' ? win + 1 : 0;
    unbeaten = m.result !== 'L' ? unbeaten + 1 : 0;
    bestWin = Math.max(bestWin, win);
    bestUnbeaten = Math.max(bestUnbeaten, unbeaten);
  }
  // current run
  let current = null;
  for (let i = matches.length - 1; i >= 0; i--) {
    const r = matches[i].result;
    if (!current) current = { type: r, count: 1 };
    else if (r === current.type) current.count++;
    else break;
  }
  return { bestWin, bestUnbeaten, current };
}

export function leagueTable(model, seasonId) {
  const num = (v) => (v == null || v === '' ? null : Number(v));
  const rows = model.data.standings
    .filter((s) => s.season_id === seasonId)
    .map((s) => {
      const w = num(s.won), d = num(s.drawn), l = num(s.lost), gf = num(s.gf), ga = num(s.ga);
      return {
        ...s,
        played: w != null || d != null || l != null ? (w || 0) + (d || 0) + (l || 0) : null,
        gd: gf != null && ga != null ? gf - ga : null,
      };
    })
    .sort((a, b) => b.points - a.points || (b.gd ?? 0) - (a.gd ?? 0) || (b.gf ?? 0) - (a.gf ?? 0) || a.team.localeCompare(b.team))
    .map((s, i) => ({ ...s, pos: i + 1, club: isClub(s.team, model.clubName) }));
  const club = rows.find((r) => r.club) || null;
  return { rows, club };
}

/* ───────────────────────── honours ───────────────────────── */

// How far Leicester got in a cup (set per season in the admin)
export const CUP_RESULTS = ['Winner', 'Final', 'Semi-final', 'Quarter-final', 'Round of 16', 'Earlier round', 'Group stage'];

// Trophies won in a season: league title (top of the entered table), cups marked "Winner",
// plus any extra trophies entered in the admin.
export function seasonHonours(model, season) {
  const out = [];
  const t = leagueTable(model, season.id);
  if (t.club && t.club.pos === 1 && t.rows.length > 1) {
    out.push({ id: `league-${season.id}`, name: `${season.tournament} title`, kind: 'league', season });
  }
  for (const cup of season.cups || []) {
    if (season.cup_results?.[cup] === 'Winner') out.push({ id: `cup-${season.id}-${cup}`, name: cup, kind: 'cup', season });
  }
  // Winning promotion play-offs counts as an honour too
  const po = seasonPlayoff(season, t.club?.pos ?? null);
  if (po?.promoted) out.push({ id: `playoff-${season.id}`, name: `${po.name} winners`, kind: 'playoff', season });
  for (const tr of model.data.trophies.filter((x) => x.season_id === season.id)) {
    out.push({ id: tr.id, name: tr.name, kind: 'other', season });
  }
  return out;
}

export function allHonours(model) {
  return model.seasons.flatMap((s) => seasonHonours(model, s));
}

/* ───────────────────────── player stats ───────────────────────── */

const round2 = (x) => Math.round(x * 100) / 100;

// Minutes in one match (normal time = 90; extra time isn't tracked).
// null when he came on / off but the minute wasn't entered.
export function minutesPlayed(r) {
  const from = cameOn(r) ? r.minute_on : 0;
  const to = cameOff(r) ? r.minute_off : 90;
  if (from == null || to == null) return null;
  return Math.max(0, Math.min(90, Number(to)) - Math.min(90, Number(from)));
}

export function playerStats(model, matches = model.matches) {
  const acc = {};
  const get = (id) =>
    (acc[id] ||= { apps: 0, goals: 0, assists: 0, potm: 0, ratingSum: 0, rated: 0, best: null, hatTricks: 0, wins: 0, cleanSheets: 0, subApps: 0, subGoals: 0, subAssists: 0, subPotm: 0, subbedOff: 0, offMinSum: 0, offMinN: 0, minutes: 0, timedApps: 0, timedGoals: 0, timedGa: 0 });
  for (const m of matches) {
    for (const r of m.lineup) {
      const a = get(r.player_id);
      a.apps++;
      a.goals += r.goals;
      a.assists += r.assists;
      if (r.potm) a.potm++;
      if (r.goals >= 3) a.hatTricks++;
      if (cameOn(r)) {
        a.subApps++;
        a.subGoals += r.goals;
        a.subAssists += r.assists;
        if (r.potm) a.subPotm++;
      }
      if (cameOff(r)) {
        a.subbedOff++;
        if (r.minute_off != null) {
          a.offMinSum += Number(r.minute_off);
          a.offMinN++;
        }
      }
      const mins = minutesPlayed(r);
      if (mins != null) {
        a.minutes += mins;
        a.timedApps++;
        a.timedGoals += r.goals;
        a.timedGa += r.goals + r.assists;
      }
      if (m.result === 'W') a.wins++;
      if (Number(m.goals_against) === 0) a.cleanSheets++;
      if (r.rating != null) {
        const v = Number(r.rating);
        a.ratingSum += v;
        a.rated++;
        a.best = a.best == null ? v : Math.max(a.best, v);
      }
    }
  }
  return model.data.players.map((p) => {
    const a = acc[p.id] || get(p.id);
    return {
      ...p,
      apps: a.apps,
      goals: a.goals,
      assists: a.assists,
      ga: a.goals + a.assists,
      potm: a.potm,
      hatTricks: a.hatTricks,
      avg_rating: a.rated ? round1(a.ratingSum / a.rated) : null,
      best_rating: a.best,
      rated: a.rated,
      winPct: a.apps ? Math.round((a.wins / a.apps) * 100) : null,
      // Clean sheets only count for goalkeepers
      cs: hasCleanSheets(p.position) ? a.cleanSheets : null,
      joined: model.joinedById?.[p.id] || null,
      // substitutions (only where they were entered)
      subApps: a.subApps,
      subGoals: a.subGoals,
      subAssists: a.subAssists,
      subPotm: a.subPotm,
      subbedOff: a.subbedOff,
      avgOffMinute: a.offMinN ? Math.round(a.offMinSum / a.offMinN) : null,
      // minutes: 90 for a full match; only matches where every needed sub minute is known count
      minutes: a.minutes,
      timedApps: a.timedApps,
      g90: a.minutes ? round2((a.timedGoals / a.minutes) * 90) : null,
      ga90: a.minutes ? round2((a.timedGa / a.minutes) * 90) : null,
    };
  });
}

export const hasCleanSheets = (pos) => positionGroup(pos) === 'GK';

export function topBy(rows, key, n = 5, filter = () => true) {
  return rows
    .filter((r) => r[key] != null && r[key] > 0 && filter(r))
    .sort((a, b) => b[key] - a[key] || (b.apps || 0) - (a.apps || 0))
    .slice(0, n);
}

/* ───────────────────────── record book ───────────────────────── */

export function recordBook(model) {
  const ms = model.matches;
  const by = (fn) => (ms.length ? [...ms].sort(fn)[0] : null);
  const biggestWin = by((a, b) => b.goals_for - b.goals_against - (a.goals_for - a.goals_against) || b.goals_for - a.goals_for);
  const worstLoss = by((a, b) => a.goals_for - a.goals_against - (b.goals_for - b.goals_against) || b.goals_against - a.goals_against);
  const mostGoals = by((a, b) => b.goals_for + b.goals_against - (a.goals_for + a.goals_against));

  let bestRating = null;
  let mostInGame = null;
  const hatTricks = [];
  for (const m of ms) {
    for (const r of m.lineup) {
      const p = model.playerById[r.player_id];
      if (r.rating != null && (!bestRating || Number(r.rating) > bestRating.value))
        bestRating = { value: Number(r.rating), player: p, match: m };
      if (r.goals > 0 && (!mostInGame || r.goals > mostInGame.value)) mostInGame = { value: r.goals, player: p, match: m };
      if (r.goals >= 3) hatTricks.push({ player: p, match: m, goals: r.goals });
    }
  }

  return {
    biggestWin: biggestWin && biggestWin.result === 'W' ? biggestWin : null,
    worstLoss: worstLoss && worstLoss.result === 'L' ? worstLoss : null,
    mostGoals: mostGoals && mostGoals.goals_for + mostGoals.goals_against > 0 ? mostGoals : null,
    bestRating,
    mostInGame,
    hatTricks,
  };
}

// Substitution facts for the whole team (null when no substitutions were entered)
export function subFacts(model) {
  let ons = 0, offs = 0, subGoals = 0, goals = 0, earliest = null, matchesWithSubs = 0, mostInMatch = null;
  for (const m of model.matches) {
    let n = 0;
    for (const r of m.lineup) {
      goals += r.goals;
      if (cameOn(r)) {
        ons++;
        n++;
        subGoals += r.goals;
      }
      if (cameOff(r)) {
        offs++;
        if (r.minute_off != null && (!earliest || Number(r.minute_off) < earliest.value))
          earliest = { value: Number(r.minute_off), player: model.playerById[r.player_id], match: m };
      }
    }
    if (n) matchesWithSubs++;
    if (n && (!mostInMatch || n > mostInMatch.value)) mostInMatch = { value: n, match: m };
  }
  if (!ons && !offs) return null;
  return { ons, offs, subGoals, goals, subGoalPct: goals ? Math.round((subGoals / goals) * 100) : 0, earliest, matchesWithSubs, mostInMatch };
}

// More player records: longest run of appearances, most goals against one club, best single seasons, biggest overall jump
export function moreRecords(model) {
  const out = {};
  // consecutive appearances (in match order)
  const run = {};
  let iron = null;
  for (const m of model.matches) {
    const played = new Set(m.lineup.map((r) => r.player_id));
    for (const id of Object.keys(run)) if (!played.has(id)) run[id] = 0;
    for (const id of played) {
      run[id] = (run[id] || 0) + 1;
      if (!iron || run[id] > iron.value) iron = { value: run[id], player: model.playerById[id] };
    }
  }
  out.ironman = iron;

  // favourite victim: most goals by one player against one opponent
  const vs = {};
  let victim = null;
  for (const m of model.matches)
    for (const r of m.lineup) {
      if (!r.goals) continue;
      const k = `${r.player_id}|${m.opponent}`;
      vs[k] = (vs[k] || 0) + r.goals;
      if (!victim || vs[k] > victim.value) victim = { value: vs[k], player: model.playerById[r.player_id], opponent: m.opponent };
    }
  out.victim = victim;

  // best single seasons
  let assists = null, rating = null;
  for (const s of model.seasons) {
    const st = playerStats(model, model.matches.filter((m) => m.season_id === s.id));
    for (const p of st) {
      if (p.assists > 0 && (!assists || p.assists > assists.value)) assists = { value: p.assists, player: p, season: s };
      if (p.rated >= 5 && (!rating || p.avg_rating > rating.value)) rating = { value: p.avg_rating, player: p, season: s, games: p.rated };
    }
  }
  out.seasonAssists = assists;
  out.seasonRating = rating;

  // biggest overall rise within one season
  let jump = null;
  for (const [pid, list] of Object.entries(model.overallsByPlayer)) {
    const bySeason = {};
    for (const o of list) if (o.season) (bySeason[o.season.id] ||= []).push(o);
    for (const arr of Object.values(bySeason)) {
      if (arr.length < 2) continue;
      const d = arr[arr.length - 1].ovr - arr[0].ovr;
      if (d > 0 && (!jump || d > jump.value)) jump = { value: d, player: model.playerById[pid], season: arr[0].season, from: arr[0].ovr, to: arr[arr.length - 1].ovr };
    }
  }
  out.seasonJump = jump;
  return out;
}

/* ───────────────────────── clubs, countries & viewers ───────────────────────── */

const keyOf = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
// "@Kev", "kev " and "@kev" are the same viewer
const handleKey = (v) => keyOf(v).replace(/^@+/, '');

// Group rows into ranked entries: { key, label, value, ...extra } (biggest first, then A→Z).
function rank(rows, keyFn, labelFn, add) {
  const map = new Map();
  for (const r of rows) {
    const key = keyFn(r);
    if (!key) continue;
    let e = map.get(key);
    if (!e) map.set(key, (e = { key, label: labelFn(r), value: 0, fee: 0, players: [], items: [], now: 0 }));
    e.value++;
    add?.(e, r);
  }
  return sortRanked([...map.values()]);
}
export const sortRanked = (list) => list.sort((a, b) => b.value - a.value || (b.fee || 0) - (a.fee || 0) || a.label.localeCompare(b.label));

// Merge ranked lists from several editions (all-time page): same key → values, fees and details added up.
export function mergeRanked(lists) {
  const map = new Map();
  for (const list of lists)
    for (const e of list) {
      const m = map.get(e.key);
      if (!m) map.set(e.key, { ...e, players: [...e.players], items: [...e.items], editions: e.editions ? [...e.editions] : undefined });
      else {
        m.value += e.value;
        m.fee += e.fee || 0;
        m.now += e.now || 0;
        m.players.push(...e.players);
        m.items.push(...e.items);
        if (e.editions) m.editions = [...new Set([...(m.editions || []), ...e.editions])];
      }
    }
  return sortRanked([...map.values()]);
}

// Who bought / loaned our players, which countries were scouted, where players come from, which viewers picked most.
export function crowdStats(model) {
  const sold = model.moves.filter((mv) => mv.type === 'sold' && mv.club);
  const loans = model.moves.filter((mv) => mv.type === 'loan' && mv.club);
  const playerRef = (p) => ({ id: p.id, name: p.name });
  return {
    buyers: rank(sold, (mv) => keyOf(mv.club), (mv) => mv.club.trim(), (e, mv) => {
      e.fee += Number(moveFee(mv) || 0);
      e.players.push(playerRef(mv.player));
    }),
    sellers: rank(model.moves.filter((mv) => mv.type === 'bought' && mv.club), (mv) => keyOf(mv.club), (mv) => mv.club.trim(), (e, mv) => {
      e.fee += Number(moveFee(mv) || 0);
      e.players.push(playerRef(mv.player));
    }),
    loanClubs: rank(loans, (mv) => keyOf(mv.club), (mv) => mv.club.trim(), (e, mv) => {
      if (!e.players.some((p) => p.id === mv.player.id)) e.players.push(playerRef(mv.player));
    }),
    scouted: rank(model.scouting, (sc) => keyOf(sc.country), (sc) => sc.country.trim(), (e, sc) => {
      if (sc.suggested_by) e.items.push(sc.suggested_by.trim());
      for (const p of model.data.players) if (p.scouting_id === sc.id) e.players.push(playerRef(p));
    }),
    nationalities: rank(model.data.players, (p) => keyOf(p.country), (p) => p.country.trim(), (e, p) => {
      e.players.push(playerRef(p));
      if (['squad', 'loan'].includes(model.statusById[p.id]?.status)) e.now++;
    }),
    kitPickers: rank(model.data.players.filter((p) => p.kit_chosen_by), (p) => handleKey(p.kit_chosen_by), (p) => p.kit_chosen_by.trim(), (e, p) => {
      e.items.push(`${p.kit_number != null ? `#${p.kit_number} ` : ''}${p.name}`);
    }),
    scoutPickers: rank(model.scouting.filter((sc) => sc.suggested_by), (sc) => handleKey(sc.suggested_by), (sc) => sc.suggested_by.trim(), (e, sc) => {
      e.items.push(sc.country.trim());
    }),
  };
}

// Transfer income of one edition: players sold, total fees, record sale.
export function transferIncome(model) {
  const sold = model.moves.filter((mv) => mv.type === 'sold');
  const fees = sold.filter((mv) => moveFee(mv) != null);
  const record = [...fees].sort((a, b) => Number(b.fee) - Number(a.fee))[0] || null;
  const bought = model.moves.filter((mv) => mv.type === 'bought');
  const paid = bought.filter((mv) => moveFee(mv) != null);
  const recordBuy = [...paid].sort((a, b) => Number(b.fee) - Number(a.fee))[0] || null;
  const income = fees.reduce((a, mv) => a + Number(mv.fee), 0);
  const spent = paid.reduce((a, mv) => a + Number(mv.fee), 0);
  return { sold: sold.length, income, record, bought: bought.length, spent, recordBuy, net: income - spent, currency: model.currency };
}

export function countBy(rows, keyFn) {
  const out = {};
  for (const r of rows) {
    const k = keyFn(r);
    if (k) out[k] = (out[k] || 0) + 1;
  }
  return Object.entries(out)
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

/* ───────────────────────── fun facts ───────────────────────── */

export function funFacts(model) {
  const ms = model.matches;
  const P = model.playerById;
  const facts = {};

  // Home / away / neutral split
  facts.home = teamRecord(ms.filter((m) => m.venue !== 'A' && m.venue !== 'N'));
  facts.away = teamRecord(ms.filter((m) => m.venue === 'A'));

  // Penalty shoot-outs
  const shootouts = ms.filter(isShootout);
  facts.shootouts = { played: shootouts.length, won: shootouts.filter((m) => m.result === 'W').length };

  // Most common scoreline (from Leicester's side, e.g. 2–1)
  const lines = {};
  for (const m of ms) {
    const k = `${m.goals_for}–${m.goals_against}`;
    lines[k] = (lines[k] || 0) + 1;
  }
  const commonLine = Object.entries(lines).sort((a, b) => b[1] - a[1])[0];
  facts.scoreline = commonLine ? { score: commonLine[0], times: commonLine[1] } : null;

  // Favourite opponent / bogey team
  const opp = {};
  for (const m of ms) {
    const o = (opp[m.opponent] ||= { team: m.opponent, P: 0, W: 0, D: 0, L: 0 });
    o.P++;
    o[m.result]++;
  }
  const opps = Object.values(opp);
  facts.favourite = opps.filter((o) => o.W > 0).sort((a, b) => b.W - a.W || a.L - b.L || b.P - a.P)[0] || null;
  facts.bogey = opps.filter((o) => o.L > 0).sort((a, b) => b.L - a.L || a.W - b.W || b.P - a.P)[0] || null;
  facts.opponentsFaced = opps.length;

  // Team clean-sheet streak and scoring run
  let cs = 0, bestCs = 0, sc = 0, bestSc = 0;
  for (const m of ms) {
    cs = m.goals_against === 0 ? cs + 1 : 0;
    sc = m.goals_for > 0 ? sc + 1 : 0;
    bestCs = Math.max(bestCs, cs);
    bestSc = Math.max(bestSc, sc);
  }
  facts.cleanSheetRun = bestCs;
  facts.scoringRun = bestSc;

  // Player scoring streak: goals in consecutive appearances
  const run = {};
  let streak = null;
  for (const m of ms) {
    for (const r of m.lineup) {
      const cur = (run[r.player_id] = r.goals > 0 ? (run[r.player_id] || 0) + 1 : 0);
      if (cur > 0 && (!streak || cur > streak.value)) streak = { value: cur, player: P[r.player_id] };
    }
  }
  facts.scoringStreak = streak;

  // Best single season for a player (goals, POTM)
  let seasonGoals = null, seasonPotm = null;
  for (const s of model.seasons) {
    const st = playerStats(model, ms.filter((m) => m.season_id === s.id));
    for (const p of st) {
      if (p.goals > 0 && (!seasonGoals || p.goals > seasonGoals.value)) seasonGoals = { value: p.goals, player: p, season: s };
      if (p.potm > 0 && (!seasonPotm || p.potm > seasonPotm.value)) seasonPotm = { value: p.potm, player: p, season: s };
    }
  }
  facts.seasonGoals = seasonGoals;
  facts.seasonPotm = seasonPotm;

  // Different goalscorers
  const scorers = new Set();
  for (const m of ms) for (const r of m.lineup) if (r.goals > 0) scorers.add(r.player_id);
  facts.differentScorers = scorers.size;

  // Best team performance by average rating
  let bestTeam = null;
  for (const m of ms) {
    const rated = m.lineup.filter((r) => r.rating != null);
    if (rated.length < 5) continue;
    const avg = rated.reduce((a, r) => a + Number(r.rating), 0) / rated.length;
    if (!bestTeam || avg > bestTeam.value) bestTeam = { value: round1(avg), match: m };
  }
  facts.bestTeamRating = bestTeam;

  // Goals by position group
  const byGroup = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  for (const m of ms) {
    for (const r of m.lineup) {
      const g = positionGroup(P[r.player_id]?.position);
      if (g) byGroup[g] += r.goals;
    }
  }
  facts.goalsByGroup = Object.entries(byGroup).map(([g, value]) => ({ label: POSITION_GROUPS[g], value }));

  // Academy intake per season
  facts.intake = model.seasons.map((s) => ({
    label: `S${s.number}`,
    value: Object.values(model.joinedById).filter((j) => j.season.id === s.id).length,
    season: s,
  }));

  return facts;
}
