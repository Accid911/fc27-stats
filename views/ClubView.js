import Link from 'next/link';
import { formatMoney, seasonLabel, loanLengthLabel } from '@/lib/data';
import Fixture from '@/components/Fixture';
import DemoNotice from '@/components/DemoNotice';
import { Kpi, plural } from '@/components/StatCards';
import { EditionCell, EditionTh, PlayerCell, StatusBadge } from '@/components/EntityBits';

// One club across every edition: players it bought or loaned from us, and our matches against it.
export default function ClubView({ club, multi, demo, currency = '£' }) {
  const money = (v) => formatMoney(v, currency);
  const { name, sold, loans, boughtFrom, matches, rec } = club;
  return (
    <>
      <DemoNotice demo={demo} />
      <div className="eyebrow">Club</div>
      <h1>{name}</h1>
      <p className="entity-intro">
        Everything between {name} and the Youth Edition clubs{multi ? ', across every edition' : ''}.
      </p>

      <section className="grid grid-kpi">
        {/* only what applies to this club */}
        {sold.length > 0 && <Kpi value={sold.length} label="Bought from us" />}
        {sold.length > 0 && <Kpi value={money(club.spent)} label="Spent on our players" gold />}
        {boughtFrom.length > 0 && <Kpi value={boughtFrom.length} label="We bought from them" />}
        {boughtFrom.length > 0 && <Kpi value={money(club.paid)} label="We paid them" />}
        {loans.length > 0 && <Kpi value={loans.length} label="Loan spells" />}
        {rec.P > 0 && <Kpi value={rec.P} label="Matches against us" />}
        {rec.P > 0 && <Kpi value={`${rec.W}-${rec.D}-${rec.L}`} label="Our record (W-D-L)" />}
      </section>

      {sold.length > 0 && (
        <section className="section">
          <h2>Players they bought</h2>
          {club.record && (
            <p className="muted" style={{ marginTop: -6 }}>
              Record buy: <Link href={club.record.href}>{club.record.player.name}</Link> for <b>{money(club.record.fee)}</b>.
            </p>
          )}
          <div className="card pad-0">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><EditionTh show={multi} /><th>Player</th><th>Pos</th><th>Season</th><th className="num">Fee</th><th className="num">Apps</th><th className="num">Goals</th><th className="num">Ast</th></tr>
                </thead>
                <tbody>
                  {sold.map((r) => (
                    <tr key={r.move.id}>
                      {multi && <EditionCell ed={r.ed} />}
                      <PlayerCell r={r} />
                      <td className="muted">{r.player.position || '—'}</td>
                      <td>{r.move.season ? <Link href={`${r.ed.base}/seasons/${r.move.season.id}`}>{seasonLabel(r.move.season)}</Link> : '—'}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{r.fee != null ? money(r.fee) : '—'}</td>
                      <td className="num">{r.stats?.apps ?? 0}</td>
                      <td className="num">{r.stats?.goals ?? 0}</td>
                      <td className="num">{r.stats?.assists ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="muted" style={{ fontSize: 13 }}>Apps, goals and assists are what he did for us before he left.</p>
        </section>
      )}

      {boughtFrom.length > 0 && (
        <section className="section">
          <h2>Players we bought from them</h2>
          <div className="card pad-0">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><EditionTh show={multi} /><th>Player</th><th>Pos</th><th></th><th>Season</th><th className="num">Fee</th><th className="num">Apps</th><th className="num">Goals</th><th>Now</th></tr>
                </thead>
                <tbody>
                  {boughtFrom.map((r) => (
                    <tr key={r.move.id}>
                      {multi && <EditionCell ed={r.ed} />}
                      <PlayerCell r={r} />
                      <td className="muted">{r.player.position || '—'}</td>
                      <td><span className="badge purple">{r.move.back ? 'Bought back' : r.player.origin === 'regen' ? 'Regen' : 'Bought'}</span></td>
                      <td>{r.move.season ? <Link href={`${r.ed.base}/seasons/${r.move.season.id}`}>{seasonLabel(r.move.season)}</Link> : '—'}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{r.fee != null ? money(r.fee) : '—'}</td>
                      <td className="num">{r.stats?.apps ?? 0}</td>
                      <td className="num">{r.stats?.goals ?? 0}</td>
                      <td><StatusBadge r={r} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {loans.length > 0 && (
        <section className="section">
          <h2>Players they loaned</h2>
          <div className="card pad-0">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><EditionTh show={multi} /><th>Player</th><th>Pos</th><th>Season</th><th>Loan</th><th>Now</th></tr>
                </thead>
                <tbody>
                  {loans.map((r) => (
                    <tr key={r.move.id}>
                      {multi && <EditionCell ed={r.ed} />}
                      <PlayerCell r={r} />
                      <td className="muted">{r.player.position || '—'}</td>
                      <td>{r.move.season ? <Link href={`${r.ed.base}/seasons/${r.move.season.id}`}>{seasonLabel(r.move.season)}</Link> : '—'}</td>
                      <td className="muted">{r.move.loan_length ? loanLengthLabel(r.move.loan_length) : '—'}</td>
                      <td><StatusBadge r={r} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {matches.length > 0 && (
        <section className="section">
          <h2>Matches against {name}</h2>
          <p className="muted" style={{ marginTop: -6 }}>
            {plural(rec.P, 'match')} · won {rec.W}, drew {rec.D}, lost {rec.L} · goals {rec.GF}–{rec.GA}
          </p>
          <div className="card pad-0">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><EditionTh show={multi} /><th>Season</th><th>Tournament</th><th>Match</th><th></th></tr>
                </thead>
                <tbody>
                  {matches.map(({ ed, match: m }) => (
                    <tr key={m.id}>
                      {multi && <EditionCell ed={ed} />}
                      <td className="muted">S{m.season.number}</td>
                      <td className="muted">{m.tournament || '—'}</td>
                      <td><Fixture m={m} clubName={ed.model.clubName} href={`${ed.base}/matches/${m.id}`} /></td>
                      <td><span className={`result ${m.result}`}>{m.result}</span></td>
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
