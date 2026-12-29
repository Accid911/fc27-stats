import Link from 'next/link';
import ClubBadge from './ClubBadge';

// Small pieces shared by the club, viewer and country pages.
export function EditionCell({ ed }) {
  if (!ed.edition) return null;
  return (
    <td className="ed-cell">
      <Link href={ed.base || '/'} title={`${ed.edition.club} · ${ed.edition.game}`}>
        <ClubBadge edition={ed.edition} size={20} />
        <span>{ed.edition.club}</span>
      </Link>
    </td>
  );
}

export const EditionTh = ({ show }) => (show ? <th>Edition</th> : null);

export function PlayerCell({ r }) {
  return (
    <td>
      <Link href={r.href} style={{ fontWeight: 600 }}>{r.player.name}</Link>
    </td>
  );
}

export function StatusBadge({ r }) {
  const color = { squad: 'green', loan: 'blue', sold: 'gold', released: '' }[r.statusKey] || '';
  return <span className={`badge ${color}`}>{r.status}</span>;
}

export function PlayerLinks({ rows }) {
  if (!rows.length) return <span className="muted">—</span>;
  return rows.map((r, i) => (
    <span key={r.player.id}>
      {i ? ', ' : ''}
      <Link href={r.href}>{r.player.name}</Link>
    </span>
  ));
}
