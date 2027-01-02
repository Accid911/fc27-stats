import Link from 'next/link';
import { clubHref, countryHref, viewerHref } from '@/lib/links';
import { loadArchive } from '@/lib/server-data';
import { buildModel, teamRecord, playerStats, topBy, allHonours, leagueTable, ordinal, seasonLabel, seasonPlayoff, crowdStats, mergeRanked, transferIncome, formatMoney } from '@/lib/data';
import RankList from '@/components/RankList';
import { plural, shortList, tally } from '@/components/StatCards';
import { editionPath } from '@/lib/editions';
import ClubBadge from '@/components/ClubBadge';
import ArchiveLocked from '@/components/ArchiveLocked';
import DemoNotice from '@/components/DemoNotice';
import { Kpi } from '@/components/StatCards';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'All-time stats' };

export default async function AllTimePage() {
  const { editions, isAdmin, demo } = await loadArchive();
  const anyOldPublic = editions.some(({ edition }) => edition.is_public && !edition.is_current);
  if (!isAdmin && !anyOldPublic) return <ArchiveLocked />;

  // Per edition
  const rows = editions.map(({ edition, data }) => {
    const model = buildModel(data);
    const stats = playerStats(model).map((p) => ({ ...p, edition, href: `${editionPath(edition)}/players/${p.id}` }));
    const honours = allHonours(model).map((h) => ({ ...h, edition }));
    const rec = teamRecord(model.matches);
    // best single-season goal tally and league finishes
    const seasonBests = model.seasons.map((s) => {
      const st = playerStats(model, model.matches.filter((m) => m.season_id === s.id));
      const best = topBy(st, 'goals', 1)[0];
      const club = leagueTable(model, s.id).club;
      return { season: s, best, club };
    });
    // clubs / countries / viewers, tagged with the edition so the merged lists can say where
    const crowd = Object.fromEntries(
      Object.entries(crowdStats(model)).map(([k, list]) => [k, list.map((e) => ({ ...e, editions: [edition.club] }))])
    );
    return { edition, model, stats, honours, rec, seasonBests, crowd, income: transferIncome(model) };
  });
  const crowd = Object.fromEntries(
    ['buyers', 'sellers', 'loanClubs', 'scouted', 'nationalities', 'kitPickers', 'scoutPickers'].map((k) => [k, mergeRanked(rows.map((r) => r.crowd[k]))])
  );
  const currency = rows[0]?.model.currency || '£';
  const money = (v) => formatMoney(v, currency);
  const totalIncome = rows.reduce((a, r) => a + r.income.income, 0);
  const totalSold = rows.reduce((a, r) => a + r.income.sold, 0);
  const totalSpent = rows.reduce((a, r) => a + r.income.spent, 0);
  const totalBought = rows.reduce((a, r) => a + r.income.bought, 0);
  const anyBought = totalBought > 0;
  const signed = (v) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${money(Math.abs(v))}`;
  const where = (e) => (rows.length > 1 && e.editions?.length ? ` · ${e.editions.join(', ')}` : '');

  const all = rows.flatMap((r) => r.stats).filter((p) => p.apps > 0);
  const total = rows.reduce(
    (a, r) => ({ seasons: a.seasons + r.model.seasons.length, P: a.P + r.rec.P, W: a.W + r.rec.W, GF: a.GF + r.rec.GF, trophies: a.trophies + r.honours.length }),
    { seasons: 0, P: 0, W: 0, GF: 0, trophies: 0 }
  );
  const leaders = (key, n = 10, filter = () => true) => topBy(all, key, n, filter);
  const bestSeasons = rows
    .flatMap((r) => r.seasonBests.filter((x) => x.best).map((x) => ({ ...x, edition: r.edition })))
    .sort((a, b) => b.best.goals - a.best.goals)
    .slice(0, 10);
  const minApps = 20;

  const Board = ({ title, rows: list, valueKey, fmt = (v) => v, empty = 'No data yet.' }) => (
    <div className="card">
      <h3 style={{ marginBottom: 8 }}>{title}</h3>
      {list.length === 0 && <p className="muted">{empty}</p>}
      {list.map((p, i) => (
        <div className="leader" key={`${p.edition.id}-${p.id}`}>
          <span className="rank">{i + 1}</span>
          <span className="name">
            <Link href={p.href}>{p.name}</Link>
            <span className="muted" style={{ display: 'block', fontSize: 12, fontWeight: 400 }}>
              {p.edition.club} · {p.edition.game}
            </span>
          </span>
          <span className="val">{fmt(p[valueKey])}</span>
        </div>
      ))}
    </div>
  );

  return (
    <>
      <DemoNotice demo={demo} />
      <div className="eyebrow">SparringDK · The Youth Edition</div>
      <h1 style={{ marginBottom: 8 }}>All-time stats</h1>
      <p className="muted" style={{ marginBottom: 24 }}>
        Every edition together. <Link className="link" href="/editions">← Back to the archive</Link>
      </p>

      <section className="grid grid-kpi">
        <Kpi value={rows.length} label="Editions" />
        <Kpi value={total.seasons} label="Seasons" />
        <Kpi value={total.P} label="Matches" />
        <Kpi value={total.P ? `${Math.round((total.W / total.P) * 100)}%` : '—'} label="Win rate" />
        <Kpi value={total.GF} label="Goals scored" />
        <Kpi value={all.length} label="Academy players used" />
        <Kpi value={total.trophies} label="Trophies" gold />
      </section>

      <section className="section">
        <h2>Edition by edition</h2>
        <div className="card pad-0">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th><th>Club</th><th>Game</th><th className="num">Seasons</th><th className="num">P</th><th>W-D-L</th>
                  <th className="num">GF</th><th className="num">🏆</th><th>Top scorer</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ edition, model, rec, honours, stats }) => {
                  const top = topBy(stats, 'goals', 1)[0];
                  return (
                    <tr key={edition.id}>
                      <td className="muted">{edition.number}</td>
                      <td>
                        <Link href={editionPath(edition)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <ClubBadge edition={edition} size={24} /> {edition.club}
                        </Link>
                        {isAdmin && !edition.is_public && <span className="muted" style={{ fontSize: 12 }}> 🔒</span>}
                      </td>
                      <td className="muted">{edition.game}</td>
                      <td className="num">{model.seasons.length}</td>
                      <td className="num">{rec.P}</td>
                      <td>{rec.P ? `${rec.W}-${rec.D}-${rec.L}` : '—'}</td>
                      <td className="num">{rec.GF}</td>
                      <td className="num">{honours.length}</td>
                      <td>{top ? `${top.name} (${top.goals})` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>All-time leaders</h2>
        <div className="grid grid-2">
          <Board title="Top scorers" rows={leaders('goals')} valueKey="goals" />
          <Board title="Most assists" rows={leaders('assists')} valueKey="assists" />
          <Board title="Most appearances" rows={leaders('apps')} valueKey="apps" />
          <Board title="Player of the Match awards" rows={leaders('potm')} valueKey="potm" />
          <Board title="Clean sheets (goalkeepers)" rows={leaders('cs')} valueKey="cs" />
          <Board
            title="Best average rating"
            rows={leaders('avg_rating', 10, (p) => p.rated >= minApps)}
            valueKey="avg_rating"
            fmt={(v) => v.toFixed(1)}
            empty={`Needs ${minApps}+ rated games.`}
          />
        </div>
      </section>

      <section className="section grid grid-2">
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>Best scoring seasons</h3>
          {bestSeasons.length === 0 && <p className="muted">No data yet.</p>}
          {bestSeasons.map(({ edition, season, best }, i) => (
            <div className="leader" key={`${edition.id}-${season.id}`}>
              <span className="rank">{i + 1}</span>
              <span className="name">
                <Link href={`${editionPath(edition)}/players/${best.id}`}>{best.name}</Link>
                <span className="muted" style={{ display: 'block', fontSize: 12, fontWeight: 400 }}>
                  {edition.club} · {seasonLabel(season)} · {season.tournament}
                </span>
              </span>
              <span className="val">{best.goals}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>Trophy cabinet</h3>
          {total.trophies === 0 && <p className="muted">No silverware yet.</p>}
          {[...rows].reverse().flatMap(({ edition, honours }) =>
            [...honours].reverse().map((h) => (
              <div className="leader" key={`${edition.id}-${h.id}`}>
                <span className="rank">🏆</span>
                <span className="name">
                  {h.name}
                  <span className="muted" style={{ display: 'block', fontSize: 12, fontWeight: 400 }}>{edition.club} · {edition.game}</span>
                </span>
                <Link className="badge gold" href={`${editionPath(edition)}/seasons/${h.season.id}`}>{seasonLabel(h.season)}</Link>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="section">
        <h2>{anyBought ? 'Transfers per edition' : 'Transfer income per edition'}</h2>
        <div className="card pad-0">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Edition</th><th className="num">Players sold</th><th className="num">Income</th>{anyBought && <><th className="num">Bought</th><th className="num">Spent</th><th className="num">Net</th></>}<th>Record sale</th></tr></thead>
              <tbody>
                {[...rows].filter((r) => r.model.seasons.length || r.income.sold || r.income.bought).sort((a, b) => b.income.income - a.income.income || a.edition.number - b.edition.number).map(({ edition, income }) => (
                  <tr key={edition.id}>
                    <td>
                      <Link href={editionPath(edition)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <ClubBadge edition={edition} size={22} /> {edition.club}
                      </Link>
                      <span className="muted"> · {edition.game}</span>
                    </td>
                    <td className="num">{income.sold}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{income.sold ? money(income.income) : '—'}</td>
                    {anyBought && (
                      <>
                        <td className="num">{income.bought}</td>
                        <td className="num">{income.bought ? money(income.spent) : '—'}</td>
                        <td className="num" style={{ fontWeight: 700 }}>{income.sold || income.bought ? signed(income.net) : '—'}</td>
                      </>
                    )}
                    <td className="muted">
                      {income.record ? (
                        <>
                          <Link href={`${editionPath(edition)}/players/${income.record.player_id}`}>{income.record.player.name}</Link> to {income.record.club} ({money(income.record.fee)})
                        </>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td style={{ fontWeight: 700 }}>All editions</td>
                  <td className="num" style={{ fontWeight: 700 }}>{totalSold}</td>
                  <td className="num" style={{ fontWeight: 700, color: 'var(--gold)' }}>{money(totalIncome)}</td>
                  {anyBought && (
                    <>
                      <td className="num" style={{ fontWeight: 700 }}>{totalBought}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{money(totalSpent)}</td>
                      <td className="num" style={{ fontWeight: 700, color: 'var(--gold)' }}>{signed(totalIncome - totalSpent)}</td>
                    </>
                  )}
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Clubs, countries &amp; viewers</h2>
        <div className="grid grid-2">
          <RankList
            title="Clubs that bought our players"
            rows={crowd.buyers.map((e) => ({ ...e, href: clubHref(e.label), sub: `${shortList(e.players.map((p) => p.name))}${e.fee ? ` · ${money(e.fee)}` : ''}${where(e)}` }))}
            empty="Nobody has been sold yet."
          />
          {crowd.sellers.length > 0 && (
            <RankList
              title="Clubs we bought players from"
              rows={crowd.sellers.map((e) => ({ ...e, href: clubHref(e.label), sub: `${shortList(e.players.map((p) => p.name))}${e.fee ? ` · ${money(e.fee)}` : ''}${where(e)}` }))}
            />
          )}
          <RankList
            title="Clubs that loaned our players"
            rows={crowd.loanClubs.map((e) => ({ ...e, href: clubHref(e.label), sub: `${plural(e.value, 'loan spell')} · ${shortList(e.players.map((p) => p.name))}${where(e)}` }))}
            empty="Nobody has been loaned out yet."
          />
          <RankList
            title="Every country scouted"
            note={crowd.scouted.length ? `${plural(crowd.scouted.length, 'country')} in total, most scouted first.` : null}
            rows={crowd.scouted.map((e) => ({ ...e, href: countryHref(e.label), sub: [e.players.length ? `found ${shortList(e.players.map((p) => p.name))}` : null, rows.length > 1 && e.editions?.length ? e.editions.join(', ') : null].filter(Boolean).join(' · ') }))}
            empty="No scouting trips yet."
          />
          <RankList
            title="Where our players come from"
            note="Every academy player of every edition."
            rows={crowd.nationalities.map((e) => ({ ...e, href: countryHref(e.label), sub: `${e.now ? `${e.now} still at their club` : 'none at their club now'}${where(e)}` }))}
            empty="No countries entered yet."
          />
          <RankList
            title="Viewers with the most kit numbers picked"
            rows={crowd.kitPickers.map((e) => ({ ...e, href: viewerHref(e.label), sub: `${shortList(e.items, 4)}${where(e)}` }))}
            empty="No kit numbers picked by viewers yet."
          />
          <RankList
            title="Viewers with the most countries scouted"
            rows={crowd.scoutPickers.map((e) => ({ ...e, href: viewerHref(e.label), sub: `${shortList(tally(e.items), 4)}${where(e)}` }))}
            empty="No scouting picks by viewers yet."
          />
        </div>
      </section>

      <section className="section">
        <h2>League finishes</h2>
        <div className="card pad-0">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Edition</th><th>Season</th><th>League</th><th>Finish</th><th className="num">Pts</th></tr></thead>
              <tbody>
                {rows.flatMap(({ edition, seasonBests }) =>
                  seasonBests.map(({ season, club }) => (
                    <tr key={`${edition.id}-${season.id}`}>
                      <td className="muted">#{edition.number} {edition.club}</td>
                      <td><Link href={`${editionPath(edition)}/seasons/${season.id}`}>{seasonLabel(season)}</Link></td>
                      <td>{season.tournament}</td>
                      <td>
                        {club ? ordinal(club.pos) : '—'}
                        {seasonPlayoff(season, club?.pos ?? null)?.promoted && <span className="badge gold" style={{ marginLeft: 6 }}>Play-off winners</span>}
                      </td>
                      <td className="num">{club ? club.points : '—'}</td>
                    </tr>
                  ))
                )}
                {total.seasons === 0 && <tr><td colSpan={5} className="muted">No seasons yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
