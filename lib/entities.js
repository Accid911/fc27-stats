// Data for the club, viewer and country pages: everything about one name, across every edition this visitor may see.
import { buildModel, playerStats, statusText, teamRecord, moveFee } from './data';
import { slugOf } from './links';

const basePath = (edition) => (!edition || edition.is_current ? '' : `/editions/${edition.number}`);

// [{ edition, base, model, stats: { [playerId]: stats } }], newest edition first
export function prepare(archive) {
  return archive
    .map(({ edition, data }) => {
      const model = buildModel(data);
      const stats = Object.fromEntries(playerStats(model).map((p) => [p.id, p]));
      return { edition, base: basePath(edition), model, stats };
    })
    .sort((a, b) => (b.edition?.number ?? 0) - (a.edition?.number ?? 0));
}

const firstName = (names) => names.find(Boolean)?.trim() || null;
const playerRow = (ed, p) => ({
  ed,
  player: p,
  href: `${ed.base}/players/${p.id}`,
  stats: ed.stats[p.id],
  status: statusText(ed.model.statusById[p.id]),
  statusKey: ed.model.statusById[p.id]?.status || 'squad',
});

export function clubDetail(eds, slug) {
  const sold = [], loans = [], boughtFrom = [], matches = [], names = [];
  for (const ed of eds) {
    for (const mv of ed.model.moves) {
      if (slugOf(mv.club) !== slug) continue;
      names.push(mv.club);
      if (mv.type === 'sold') sold.push({ ...playerRow(ed, mv.player), move: mv, fee: moveFee(mv) });
      else if (mv.type === 'loan') loans.push({ ...playerRow(ed, mv.player), move: mv });
      else if (mv.type === 'bought') boughtFrom.push({ ...playerRow(ed, mv.player), move: mv, fee: moveFee(mv) });
    }
    for (const m of ed.model.matches) {
      if (slugOf(m.opponent) !== slug) continue;
      names.push(m.opponent);
      matches.push({ ed, match: m });
    }
  }
  const name = firstName(names);
  if (!name) return null;
  const spent = sold.reduce((a, r) => a + Number(r.fee || 0), 0);
  const record = [...sold].filter((r) => r.fee != null).sort((a, b) => Number(b.fee) - Number(a.fee))[0] || null;
  return {
    name, sold, loans, boughtFrom, matches: matches.reverse(), // newest first
    paid: boughtFrom.reduce((a, r) => a + Number(r.fee || 0), 0),
    spent, record, rec: teamRecord(matches.map((x) => x.match)),
    loanPlayers: new Set(loans.map((r) => `${r.ed.edition?.id}-${r.player.id}`)).size,
  };
}

export function viewerDetail(eds, slug) {
  const kits = [], scouts = [], names = [];
  for (const ed of eds) {
    for (const p of ed.model.data.players) {
      if (slugOf(p.kit_chosen_by) !== slug) continue;
      names.push(p.kit_chosen_by);
      kits.push(playerRow(ed, p));
    }
    for (const sc of ed.model.scouting) {
      if (slugOf(sc.suggested_by) !== slug) continue;
      names.push(sc.suggested_by);
      const found = ed.model.data.players.filter((p) => p.scouting_id === sc.id).map((p) => playerRow(ed, p));
      scouts.push({ ed, sc, found });
    }
  }
  const name = firstName(names);
  if (!name) return null;
  kits.sort((a, b) => (b.ed.edition?.number ?? 0) - (a.ed.edition?.number ?? 0) || (a.player.kit_chosen_episode ?? 1e9) - (b.player.kit_chosen_episode ?? 1e9));
  const sum = (k) => kits.reduce((a, r) => a + (r.stats?.[k] || 0), 0);
  return {
    name, kits, scouts,
    pickedGoals: sum('goals'), pickedApps: sum('apps'),
    found: scouts.reduce((a, s) => a + s.found.length, 0),
    countries: new Set(scouts.map((s) => slugOf(s.sc.country))).size,
  };
}

export function countryDetail(eds, slug) {
  const players = [], trips = [], names = [];
  for (const ed of eds) {
    for (const p of ed.model.data.players) {
      if (slugOf(p.country) !== slug) continue;
      names.push(p.country);
      players.push(playerRow(ed, p));
    }
    for (const sc of ed.model.scouting) {
      if (slugOf(sc.country) !== slug) continue;
      names.push(sc.country);
      trips.push({ ed, sc, found: ed.model.data.players.filter((p) => p.scouting_id === sc.id).map((p) => playerRow(ed, p)) });
    }
  }
  const name = firstName(names);
  if (!name) return null;
  const sum = (k) => players.reduce((a, r) => a + (r.stats?.[k] || 0), 0);
  return {
    name, players, trips,
    goals: sum('goals'), apps: sum('apps'),
    atClub: players.filter((r) => ['squad', 'loan'].includes(r.statusKey)).length,
  };
}
