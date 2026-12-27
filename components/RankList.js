import Link from 'next/link';

// A ranked list card (clubs, countries, viewers…). The first `limit` rows show, the rest fold out.
// rows: [{ key, label, value, sub?, href? }]
export default function RankList({ title, rows, format = (v) => v, limit = 10, empty = 'No data yet.', note = null }) {
  const row = (r, i) => (
    <div className="leader" key={r.key}>
      <span className="rank">{i + 1}</span>
      <span className="name">
        {r.href ? <Link href={r.href}>{r.label}</Link> : r.label}
        {r.sub && <span className="muted rank-sub">{r.sub}</span>}
      </span>
      <span className="val">{format(r.value, r)}</span>
    </div>
  );
  const shown = rows.slice(0, limit);
  const rest = rows.slice(limit);
  return (
    <div className="card">
      <h3 style={{ marginBottom: 8 }}>{title}</h3>
      {note && <p className="muted" style={{ fontSize: 13, margin: '-4px 0 6px' }}>{note}</p>}
      {rows.length === 0 && <p className="muted">{empty}</p>}
      {shown.map(row)}
      {rest.length > 0 && (
        <details className="rank-more">
          <summary>Show all {rows.length}</summary>
          {rest.map((r, i) => row(r, i + limit))}
        </details>
      )}
    </div>
  );
}
