import Link from 'next/link';
import { fixture, seasonLabel } from '@/lib/data';

// "Cole, Grant, Doyle +2 more"
export const shortList = (names, n = 3) => (names.length > n ? `${names.slice(0, n).join(', ')} +${names.length - n} more` : names.join(', '));

export const plural = (n, word) =>
  `${n} ${n === 1 ? word : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}${/(s|x|ch|sh)$/.test(word) ? 'es' : 's'}`}`;

// ["Brazil", "Brazil", "Japan"] → ["Brazil ×2", "Japan"]
export const tally = (items) => {
  const m = new Map();
  for (const it of items) m.set(it, (m.get(it) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => (n > 1 ? `${k} ×${n}` : k));
};

export function Kpi({ value, label, gold }) {
  return (
    <div className="card kpi">
      <div className="value" style={{ color: gold ? 'var(--gold)' : undefined }}>{value}</div>
      <div className="label">{label}</div>
    </div>
  );
}

export function Mini({ value, label }) {
  return (
    <div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 800, lineHeight: 1 }}>{value}</div>
      <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{label}</div>
    </div>
  );
}

export function Record({ label, big, sub }) {
  return (
    <div className="card record-card">
      <div className="label">{label}</div>
      <div className="big">{big}</div>
      <div className="sub">{sub}</div>
    </div>
  );
}

export function MatchRecord({ label, m, clubName, base = '' }) {
  if (!m) return <Record label={label} big="—" sub="Not yet" />;
  const f = fixture(m, clubName);
  const short = (t) => (t.club ? clubName.split(' ')[0] : t.name);
  return (
    <div className="card record-card">
      <div className="label">{label}</div>
      <div className="big">{f.home.goals}–{f.away.goals}{f.pens ? <span style={{ fontSize: 16 }}> ({f.home.pens}–{f.away.pens} p)</span> : null}</div>
      <div className="sub">
        <Link href={`${base}/matches/${m.id}`}>{short(f.home)} v {short(f.away)}</Link> · {seasonLabel(m.season)}
      </div>
    </div>
  );
}

export function PlayerRecord({ label, r, fmt = (v) => v, base = '' }) {
  if (!r) return <Record label={label} big="—" sub="Not yet" />;
  return (
    <div className="card record-card">
      <div className="label">{label}</div>
      <div className="big">{fmt(r.value)}</div>
      <div className="sub">
        <Link href={`${base}/players/${r.player.id}`}>{r.player.name}</Link> vs <Link href={`${base}/matches/${r.match.id}`}>{r.match.opponent}</Link>
      </div>
    </div>
  );
}
