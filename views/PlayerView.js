import Link from 'next/link';
import { clubHref, countryHref, viewerHref } from '@/lib/links';
import { notFound } from 'next/navigation';
import {
  buildModel, playerStats, seasonLabel, statusText, formatMoney, moveFee, fixtureText, loanLengthLabel, momentLabel, momentShort, overallSummary,
  STATUS_BADGE, MOVE_LABEL, moveLabel, playerOrigin, playerSpells } from '@/lib/data';
import OverallChart from '@/components/OverallChart';
import AdminEditLink from '@/components/AdminEditLink';
import RatingChart from '@/components/RatingChart';
import SortableTable from '@/components/SortableTable';
import Fixture from '@/components/Fixture';
import DemoNotice from '@/components/DemoNotice';

// The match log shows the latest matches; the full list is one click away (keeps long careers light).
const LOG_LIMIT = 30;

export function metaFor(data, id) {
  try {
    const model = buildModel(data);
    const p = playerStats(model).find((x) => x.id === id);
    if (!p) return { title: 'Player not found' };
    const bits = [`${p.apps} apps`, `${p.goals} goals`, `${p.assists} assists`];
    if (p.cs != null) bits.push(`${p.cs} clean sheets`);
    if (p.avg_rating != null) bits.push(`${p.avg_rating.toFixed(1)} avg rating`);
    const title = `${p.name} – ${p.goals} goals, ${p.assists} assists`;
    const description = `${[p.position, p.country].filter(Boolean).join(' · ')} · ${bits.join(', ')} in SparringDK’s Youth Edition career with ${model.clubName}.`;
    return { title, description, openGraph: { title, description }, twitter: { title, description } };
  } catch {
    return { title: 'Player' };
  }
}

export default function PlayerView({ data, id, base = '', edition = null, fullLog = false }) {
  const model = buildModel(data);
  const player = model.playerById[id];
  if (!player) notFound();

  const all = playerStats(model).find((p) => p.id === id);
  const st = model.statusById[id];
  const moves = model.moves.filter((mv) => mv.player_id === id).reverse();
  const bySeason = model.seasons
    .map((s) => {
      const st = playerStats(model, model.matches.filter((m) => m.season_id === s.id)).find((p) => p.id === id);
      return st.apps ? { ...st, id: s.id, season: seasonLabel(s), number: s.number, tournament: s.tournament, href: `${base}/seasons/${s.id}` } : null;
    })
    .filter(Boolean);

  const log = model.matches
    .map((m) => ({ m, r: m.lineup.find((x) => x.player_id === id) }))
    .filter((x) => x.r)
    .reverse();

  // Rating in every match he got one, oldest first (for the graph)
  const ratingPoints = model.matches
    .map((m) => ({ m, r: m.lineup.find((x) => x.player_id === id) }))
    .filter((x) => x.r && x.r.rating != null && x.r.rating !== '')
    .map(({ m, r }) => ({
      id: m.id,
      rating: Number(r.rating),
      result: m.result,
      season: m.season.number,
      label: `S${m.season.number} · ${fixtureText(m, model.clubName)}`,
      sub: [m.tournament, r.goals ? `${r.goals} goal${r.goals > 1 ? 's' : ''}` : null, r.assists ? `${r.assists} assist${r.assists > 1 ? 's' : ''}` : null, r.potm ? '★ Player of the Match' : null]
        .filter(Boolean)
        .join(' · '),
      href: `${base}/matches/${m.id}`,
    }));

  // Overall rating over time
  const ovr = overallSummary(model, id);
  const ovrPoints = (ovr?.history || []).map((o) => ({
    id: o.id, ovr: o.ovr, season: o.season?.number ?? null, label: momentShort(o.moment), long: momentLabel(o.moment), episode: o.episode,
  }));
  const scouted = model.scoutingById[player.scouting_id] || null;

  // regen / bought back, and his spells at the club
  const origin = playerOrigin(model, id);
  const spells = playerSpells(model, id);
  const fee = (mv) => (moveFee(mv) != null ? ` for ${formatMoney(moveFee(mv), model.currency)}` : '');

  const kpis = [
    ...(ovr ? [['Overall', ovr.latest.ovr]] : []),
    ['Apps', all.apps],
    ['Goals', all.goals],
    ['Assists', all.assists],
    ['POTM', all.potm],
    ...(all.cs != null ? [['Clean sheets', all.cs]] : []),
    ['Avg rating', all.avg_rating ?? '—'],
    ['Best rating', all.best_rating ?? '—'],
    ['Win %', all.winPct != null ? `${all.winPct}%` : '—'],
    // only once the starting XI is being entered
    ...(all.subApps > 0 ? [['Came on as a sub', all.subApps]] : []),
    ...(all.subbedOff > 0 ? [['Substituted off', all.subbedOff]] : []),
    ...(all.subGoals > 0 ? [['Goals as a sub', all.subGoals]] : []),
  ];

  return (
    <>
      <DemoNotice demo={data.demo} />
      <div className="eyebrow">
        {player.position || 'Player'}
        {player.country ? <> · <Link className="name-link" href={countryHref(player.country)}>{player.country}</Link></> : ''}
        {all.joined ? ` · Joined ${seasonLabel(all.joined.season)}` : ''}
      </div>
      <h1>
        {player.kit_number != null && <span className="kit-no" title={`Kit number ${player.kit_number}`}>{player.kit_number}</span>}
        {player.name}
      </h1>
      <div className="row" style={{ marginTop: 12 }}>
        <span className={`badge ${STATUS_BADGE[st.status]}`}>{statusText(st)}</span>
        {origin.regen && <span className="badge purple">Regen</span>}
        {origin.boughtBack && <span className="badge purple">Bought back</span>}
        {all.hatTricks > 0 && <span className="badge gold">{all.hatTricks} hat-trick{all.hatTricks > 1 ? 's' : ''}</span>}
        <AdminEditLink href={`/admin?player=${encodeURIComponent(id)}`} label="✎ Edit player, transfers & loans" />
      </div>
      {player.kit_number != null && player.kit_chosen_by && (
        <p className="kit-credit">
          #{player.kit_number} picked by <Link className="name-link" href={viewerHref(player.kit_chosen_by)}><b>{player.kit_chosen_by}</b></Link>
          {player.kit_chosen_episode ? <> in episode {player.kit_chosen_episode}</> : null}
        </p>
      )}
      {origin.regen && origin.bought && (
        <p className="kit-credit">
          Regen · bought from {origin.bought.club ? <Link className="name-link" href={clubHref(origin.bought.club)}><b>{origin.bought.club}</b></Link> : 'another club'}
          {fee(origin.bought)}
          {origin.bought.season ? <> in {seasonLabel(origin.bought.season)}</> : null}
        </p>
      )}
      {origin.boughtBack && (
        <p className="kit-credit">
          Bought back from {origin.boughtBack.club ? <Link className="name-link" href={clubHref(origin.boughtBack.club)}><b>{origin.boughtBack.club}</b></Link> : 'another club'}
          {fee(origin.boughtBack)}
          {origin.boughtBack.season ? <> in {seasonLabel(origin.boughtBack.season)}</> : null}
        </p>
      )}
      {spells.length > 1 && (
        <p className="kit-credit">
          Spells at the club:{' '}
          {spells.map((sp, i) => (
            <span key={i}>
              {i ? ' · ' : ''}
              <b>{['First', 'Second', 'Third', 'Fourth', 'Fifth'][i] || `${i + 1}th`}</b>{' '}
              {sp.from ? `S${sp.from.number}` : '?'}–{sp.to ? `S${sp.to.number}` : 'now'}
            </span>
          ))}
        </p>
      )}
      {scouted && (
        <p className="kit-credit">
          Found when scouting <Link className="link" href={countryHref(scouted.country)}><b>{scouted.country}</b></Link> in{' '}
          <Link className="name-link" href={`${base}/seasons/${scouted.season_id}#scouting`}>{seasonLabel(scouted.season)}</Link>
          {scouted.suggested_by ? <>, suggested by <Link className="name-link" href={viewerHref(scouted.suggested_by)}><b>{scouted.suggested_by}</b></Link></> : null}
          {scouted.episode ? <> (episode {scouted.episode})</> : null}
        </p>
      )}

      <section className="section grid grid-kpi">
        {kpis.map(([label, value]) => (
          <div className="card kpi" key={label}>
            <div className="value">{value}</div>
            <div className="label">{label}</div>
          </div>
        ))}
      </section>

      {ovr && (
        <section className="section">
          <h2>Overall rating</h2>
          <div className="card">
            <p className="ovr-summary">
              <span>{momentLabel(ovr.first.moment)}{ovr.first.season ? ` (S${ovr.first.season.number})` : ''}: <b>{ovr.first.ovr}</b></span>
              <span>Now: <b>{ovr.latest.ovr}</b></span>
              {ovr.history.length > 1 && (
                <span className={ovr.growth > 0 ? 'ovr-up' : ovr.growth < 0 ? 'ovr-down' : ''}>
                  {ovr.growth > 0 ? `+${ovr.growth}` : ovr.growth} since then
                </span>
              )}
              {ovr.peak > ovr.latest.ovr && <span>Peak: <b>{ovr.peak}</b></span>}
            </p>
            <OverallChart points={ovrPoints} />
          </div>
        </section>
      )}

      {ratingPoints.length >= 2 && (
        <section className="section">
          <h2>Rating per match</h2>
          <div className="card">
            <RatingChart points={ratingPoints} />
          </div>
        </section>
      )}

      <section className="section">
        <h2>Season by season</h2>
        <div className="card pad-0">
          <SortableTable
            rows={bySeason}
            defaultSort="number"
            columns={[
              { key: 'season', label: 'Season', href: 'href' },
              { key: 'tournament', label: 'League' },
              { key: 'apps', label: 'Apps', num: true },
              { key: 'goals', label: 'Goals', num: true },
              { key: 'assists', label: 'Ast', num: true },
              { key: 'ga', label: 'G+A', num: true },
              { key: 'potm', label: 'POTM', num: true },
              ...(all.cs != null ? [{ key: 'cs', label: 'CS', num: true }] : []),
              { key: 'avg_rating', label: 'Avg', num: true, decimals: 1 },
              { key: 'best_rating', label: 'Best', num: true, decimals: 1 },
            ]}
          />
        </div>
      </section>

      {moves.length > 0 && (
        <section className="section">
          <h2>Transfers &amp; loans</h2>
          <div className="card pad-0">
            <div className="table-wrap">
              <table>
                <thead><tr><th>Season</th><th>Date</th><th>What</th><th>Club</th><th className="num">Fee</th><th>Notes</th></tr></thead>
                <tbody>
                  {moves.map((mv) => (
                    <tr key={mv.id}>
                      <td>{mv.season ? seasonLabel(mv.season) : '—'}</td>
                      <td className="muted">{mv.moved_on || '—'}</td>
                      <td style={{ fontWeight: 600 }}>
                        {moveLabel(mv)}
                        {mv.type === 'loan' && mv.loan_length ? <span className="muted" style={{ fontWeight: 400 }}> · {loanLengthLabel(mv.loan_length)}</span> : null}
                      </td>
                      <td>{mv.club ? <Link href={clubHref(mv.club)}>{mv.club}</Link> : '—'}</td>
                      <td className="num">{moveFee(mv) != null ? formatMoney(moveFee(mv), model.currency) : '—'}</td>
                      <td className="muted" style={{ whiteSpace: 'normal' }}>{mv.notes || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <h2>Match log</h2>
        {log.length > LOG_LIMIT && (
          <p className="muted" style={{ marginTop: -6 }}>
            {fullLog ? (
              <>All {log.length} matches · <Link className="link" href={`${base}/players/${id}`} scroll={false}>Show only the latest {LOG_LIMIT}</Link></>
            ) : (
              <>Latest {LOG_LIMIT} of {log.length} matches · <Link className="link" href={`${base}/players/${id}?log=all`} scroll={false}>Show all</Link></>
            )}
          </p>
        )}
        <div className="card pad-0">
          {log.length === 0 ? (
            <p className="muted" style={{ padding: 20, margin: 0 }}>Hasn’t played yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Season</th><th>Tournament</th><th>Match</th><th></th><th className="num">Rating</th><th className="num">G</th><th className="num">A</th><th></th></tr>
                </thead>
                <tbody>
                  {(fullLog ? log : log.slice(0, LOG_LIMIT)).map(({ m, r }) => (
                    <tr key={m.id} className={r.potm ? 'is-potm' : ''}>
                      <td className="muted">S{m.season.number}</td>
                      <td className="muted">{m.tournament || '—'}</td>
                      <td><Fixture m={m} clubName={model.clubName} href={`${base}/matches/${m.id}`} /></td>
                      <td><span className={`result ${m.result}`}>{m.result}</span></td>
                      <td className="num" style={{ fontWeight: 700 }}>{r.rating != null ? Number(r.rating).toFixed(1) : '—'}</td>
                      <td className="num">{r.goals || ''}</td>
                      <td className="num">{r.assists || ''}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {r.potm ? <span className="badge gold">★</span> : ''}
                        {r.started === false && <span className="sub-note on" title="Came on as a sub"> ▲{r.minute_on ? ` ${r.minute_on}′` : ''}</span>}
                        {r.came_off === true && <span className="sub-note off" title="Came off"> ▼{r.minute_off ? ` ${r.minute_off}′` : ''}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
