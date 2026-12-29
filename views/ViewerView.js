import Link from 'next/link';
import { seasonLabel } from '@/lib/data';
import { countryHref } from '@/lib/links';
import DemoNotice from '@/components/DemoNotice';
import { Kpi } from '@/components/StatCards';
import { EditionCell, EditionTh, PlayerCell, PlayerLinks, StatusBadge } from '@/components/EntityBits';

// One viewer across every edition: the kit numbers they picked and the countries they had scouted.
export default function ViewerView({ viewer, multi, demo }) {
  const { name, kits, scouts } = viewer;
  return (
    <>
      <DemoNotice demo={demo} />
      <div className="eyebrow">Viewer</div>
      <h1 style={{ textTransform: 'none' }}>{name}</h1>
      <p className="entity-intro">
        Every kit number {name} picked and every country they had scouted{multi ? ', across every Youth Edition' : ''}.
      </p>

      <section className="grid grid-kpi">
        {kits.length > 0 && <Kpi value={kits.length} label="Kit numbers picked" />}
        {kits.length > 0 && <Kpi value={viewer.pickedGoals} label="Goals by their picks" gold />}
        {kits.length > 0 && <Kpi value={viewer.pickedApps} label="Apps by their picks" />}
        {scouts.length > 0 && <Kpi value={scouts.length} label="Scouting picks" />}
        {scouts.length > 0 && <Kpi value={viewer.countries} label="Different countries" />}
        {scouts.length > 0 && <Kpi value={viewer.found} label="Players found" />}
      </section>

      {kits.length > 0 && (
        <section className="section">
          <h2>Kit numbers picked</h2>
          <div className="card pad-0">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><EditionTh show={multi} /><th className="num">No.</th><th>Player</th><th>Pos</th><th className="num">Episode</th><th className="num">Apps</th><th className="num">Goals</th><th className="num">Ast</th><th>Now</th></tr>
                </thead>
                <tbody>
                  {kits.map((r) => (
                    <tr key={`${r.ed.edition?.id}-${r.player.id}`}>
                      {multi && <EditionCell ed={r.ed} />}
                      <td className="num">{r.player.kit_number != null ? <span className="kit-no small">{r.player.kit_number}</span> : '—'}</td>
                      <PlayerCell r={r} />
                      <td className="muted">{r.player.position || '—'}</td>
                      <td className="num muted">{r.player.kit_chosen_episode ?? '—'}</td>
                      <td className="num">{r.stats?.apps ?? 0}</td>
                      <td className="num">{r.stats?.goals ?? 0}</td>
                      <td className="num">{r.stats?.assists ?? 0}</td>
                      <td><StatusBadge r={r} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {scouts.length > 0 && (
        <section className="section">
          <h2>Countries scouted</h2>
          <div className="card pad-0">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><EditionTh show={multi} /><th>Country</th><th>Season</th><th className="num">Episode</th><th>Players found</th></tr>
                </thead>
                <tbody>
                  {scouts.map(({ ed, sc, found }) => (
                    <tr key={sc.id}>
                      {multi && <EditionCell ed={ed} />}
                      <td><Link href={countryHref(sc.country)} style={{ fontWeight: 600 }}>{sc.country}</Link></td>
                      <td><Link href={`${ed.base}/seasons/${sc.season_id}#scouting`}>{seasonLabel(sc.season)}</Link></td>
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
