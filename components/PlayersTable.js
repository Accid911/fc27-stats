'use client';

import { useState } from 'react';
import SortableTable from './SortableTable';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'squad', label: 'In squad' },
  { key: 'sold', label: 'Transferred' },
  { key: 'loan', label: 'On loan' },
  { key: 'released', label: 'Released' },
];

// How a player came to the club (rows carry isRegen / isBack)
const ORIGINS = [
  { key: 'any', label: 'Everyone', test: () => true },
  { key: 'academy', label: 'Academy', test: (r) => !r.isRegen },
  { key: 'regen', label: 'Regens', test: (r) => r.isRegen },
  { key: 'back', label: 'Bought back', test: (r) => r.isBack },
];

// Players table with a status filter (rows carry statusKey: squad | sold | loan | released)
// and, once there are regens or buy-backs, an origin filter.
export default function PlayersTable({ rows, columns, defaultSort }) {
  const [filter, setFilter] = useState('all');
  const [origin, setOrigin] = useState('any');
  const originTest = ORIGINS.find((o) => o.key === origin).test;
  const base = rows.filter(originTest);
  const count = (k) => (k === 'all' ? base.length : base.filter((r) => r.statusKey === k).length);
  // "Released" only shows up once somebody has actually been released.
  const filters = FILTERS.filter((f) => f.key !== 'released' || rows.some((r) => r.statusKey === 'released'));
  const origins = ORIGINS.filter((o) => o.key === 'any' || o.key === 'academy' || rows.some(o.test));
  const shown = filter === 'all' ? base : base.filter((r) => r.statusKey === filter);

  const chip = (on, onClick, label, n) => (
    <button type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>
      {label} {n != null && <span className="muted">({n})</span>}
    </button>
  );

  return (
    <>
      <div className="chips" role="group" aria-label="Filter players by status" style={{ marginBottom: 10 }}>
        {filters.map((f) => <span key={f.key}>{chip(filter === f.key, () => setFilter(f.key), f.label, count(f.key))}</span>)}
      </div>
      {origins.length > 2 && (
        <div className="chips" role="group" aria-label="Filter players by how they joined" style={{ marginBottom: 14 }}>
          {origins.map((o) => <span key={o.key}>{chip(origin === o.key, () => setOrigin(o.key), o.label, rows.filter(o.test).length)}</span>)}
        </div>
      )}
      {origins.length <= 2 && <div style={{ marginBottom: 4 }} />}
      <div className="card pad-0">
        {shown.length ? (
          <SortableTable rows={shown} columns={columns} defaultSort={defaultSort} rank />
        ) : (
          <p className="muted" style={{ padding: 20, margin: 0 }}>No players here.</p>
        )}
      </div>
    </>
  );
}
