import Link from 'next/link';
import { seasonLabel } from '@/lib/data';
import { viewerHref } from '@/lib/links';
import DemoNotice from '@/components/DemoNotice';
import { Kpi } from '@/components/StatCards';
import { EditionCell, EditionTh, PlayerCell, PlayerLinks, StatusBadge } from '@/components/EntityBits';

// One country across every edition: every academy player from there, and the scouting trips to it.
export default function CountryView({ country, multi, demo }) {
  const { name, players, trips } = country;
  const sorted = [...players].sort(
    (a, b) => (b.ed.edition?.number ?? 0) - (a.ed.edition?.number ?? 0) || (b.stats?.apps || 0) - (a.stats?.apps || 0) || a.player.name.localeCompare(b.player.name)
  );
  return (
    <>
      <DemoNotice demo={demo} />
      <div className="eyebrow">Country</div>
      <h1>{name}</h1>
      <p className="entity-intro">Every academy player from {name}{multi ? ' in every Youth Edition' : ''}, and every time the viewers scouted it.</p>

      <section className="grid grid-kpi">
        <Kpi value={players.length} label="Players" />
        {players.length > 0 && <Kpi value={country.atClub} label="Still at their club" />}
        {players.length > 0 && <Kpi value={country.apps} label="Appearances" />}
        {players.length > 0 && <Kpi value={country.goals} label="Goals" gold />}
        {trips.length > 0 && <Kpi value={trips.length} label="Times scouted" />}
      </section>

      <section className="section">
        <h2>Players from {name}</h2>
        <div className="card pad-0">
          {sorted.length === 0 ? (
            <p className="muted" style={{ padding: 20, margin: 0 }}>No academy players from {name} yet — it has only been scouted.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><EditionTh show={multi} /><th>Player</th><th>Pos</th><th>Joined</th><th className="num">Apps</th><th className="num">Goals</th><th className="num">Ast</th><th className="num">Avg</th><th>Now</th></tr>
                </thead>
                <tbody>
                  {sorted.map((r) => (
                    <tr key={`${r.ed.edition?.id}-${r.player.id}`}>
                      {multi && <EditionCell ed={r.ed} />}
                      <PlayerCell r={r} />
                      <td className="muted">{r.player.position || '—'}</td>
                      <td className="muted">{r.stats?.joined ? seasonLabel(r.stats.joined.season) : '—'}</td>
                      <td className="num">{r.stats?.apps ?? 0}</td>
                      <td className="num">{r.stats?.goals ?? 0}</td>
                      <td className="num">{r.stats?.assists ?? 0}</td>
                      <td className="num">{r.stats?.avg_rating != null ? r.stats.avg_rating.toFixed(1) : '—'}</td>
                      <td><StatusBadge r={r} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {trips.length > 0 && (
        <section className="section">
          <h2>Scouting trips to {name}</h2>
          <div className="card pad-0">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><EditionTh show={multi} /><th>Season</th><th>Suggested by</th><th className="num">Episode</th><th>Players found</th></tr>
                </thead>
                <tbody>
                  {trips.map(({ ed, sc, found }) => (
                    <tr key={sc.id}>
                      {multi && <EditionCell ed={ed} />}
                      <td><Link href={`${ed.base}/seasons/${sc.season_id}#scouting`}>{seasonLabel(sc.season)}</Link></td>
                      <td>{sc.suggested_by ? <Link href={viewerHref(sc.suggested_by)}>{sc.suggested_by}</Link> : <span className="muted">—</span>}</td>
                      <td className="num muted">{sc.episode ?? '—'}</td>
                      <td style={{ whiteSpace: 'normal' }}><PlayerLinks rows={found} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
