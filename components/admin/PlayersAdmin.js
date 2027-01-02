'use client';

import { useMemo, useRef, useState } from 'react';
import {
  buildModel, formatMoney, loanLengthLabel, momentLabel, moveFee, parseMoney, seasonLabel, statusText,
  LOAN_LENGTHS, MOVE_LABEL, OVR_MOMENTS, STATUS_BADGE, STATUS_LABEL, moveLabel } from '@/lib/data';
import { COUNTRIES, POSITIONS, capitalizeName, positionOrder } from '@/lib/constants';

const STATUS_ORDER = { squad: 0, loan: 1, sold: 2, released: 3 };

// Kit number: '' = no number. Returns null (none), a number 1–99, or NaN when invalid.
const parseKit = (v) => {
  const t = String(v ?? '').trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 1 && n <= 99 ? n : NaN;
};

// Who else (still at the club or on loan) already wears this number?
function kitTakenBy(model, kit, exceptId) {
  if (kit == null || Number.isNaN(kit)) return null;
  return model.data.players.find(
    (p) => p.id !== exceptId && Number(p.kit_number) === kit && ['squad', 'loan'].includes(model.statusById[p.id]?.status)
  );
}

// Overall rating: '' = none, otherwise 1–99 (NaN when invalid)
const parseOvr = (v) => {
  const t = String(v ?? '').trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 1 && n <= 99 ? n : NaN;
};
const digits = (v, n) => String(v).replace(/[^0-9]/g, '').slice(0, n);

// "S2 · Denmark — @nordicfox, ep. 22"
export const scoutingLabel = (sc) =>
  `S${sc.season.number} · ${sc.country}${sc.suggested_by || sc.episode ? ' — ' : ''}${[sc.suggested_by, sc.episode ? `ep. ${sc.episode}` : null].filter(Boolean).join(', ')}`;

function ScoutingSelect({ model, value, onChange }) {
  if (!model.scouting.length) return null;
  return (
    <label>
      Found when scouting
      <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {[...model.scouting].reverse().map((sc) => <option key={sc.id} value={sc.id}>{scoutingLabel(sc)}</option>)}
      </select>
    </label>
  );
}

function KitField({ value, onChange, model, exceptId }) {
  const kit = parseKit(value);
  const taken = kitTakenBy(model, kit, exceptId);
  return (
    <label>
      Kit number
      <input value={value} onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, '').slice(0, 2))} placeholder="none" inputMode="numeric" title="Leave empty for no number" />
      {(Number.isNaN(kit) || taken) && (
        <span style={{ fontSize: 12, color: 'var(--gold)' }}>{Number.isNaN(kit) ? '1 to 99' : `${taken.name} also has #${kit}`}</span>
      )}
    </label>
  );
}

export default function PlayersAdmin({ data, api, onChanged, edition = null, openPlayerId = null }) {
  const model = useMemo(() => buildModel(data), [data]);
  const [editingId, setEditingId] = useState(openPlayerId);
  const [filter, setFilter] = useState('all');

  const editing = editingId && model.playerById[editingId];
  if (editing) {
    return <PlayerPanel key={editingId} model={model} player={editing} api={api} onChanged={onChanged} onClose={() => setEditingId(null)} />;
  }

  const rows = data.players
    .filter((p) => filter === 'all' || model.statusById[p.id].status === filter)
    .sort(
      (a, b) =>
        STATUS_ORDER[model.statusById[a.id].status] - STATUS_ORDER[model.statusById[b.id].status] ||
        positionOrder(a.position) - positionOrder(b.position) ||
        a.name.localeCompare(b.name)
    );
  const count = (s) => data.players.filter((p) => model.statusById[p.id].status === s).length;

  return (
    <>
      <QuickAdd api={api} onChanged={onChanged} model={model} edition={edition} />

      <div className="row" style={{ margin: '20px 0 12px' }}>
        <div className="chips">
          {['all', 'squad', 'loan', 'sold', 'released'].map((f) => (
            <button key={f} type="button" className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>
              {f === 'all' ? `All (${data.players.length})` : `${STATUS_LABEL[f]} (${count(f)})`}
            </button>
          ))}
        </div>
      </div>

      <div className="card pad-0">
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th className="num">No.</th><th>Name</th><th>Pos</th><th>Country</th><th>Joined</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={7} className="muted">No players here.</td></tr>}
              {rows.map((p) => {
                const st = model.statusById[p.id];
                return (
                  <tr key={p.id}>
                    <td className="num muted">{p.kit_number ?? '—'}</td>
                    <td style={{ fontWeight: 600 }}>{p.name}{p.origin === 'regen' && <span className="badge purple" style={{ marginLeft: 8 }}>Regen</span>}</td>
                    <td>{p.position || '—'}</td>
                    <td>{p.country || '—'}</td>
                    <td className="muted">
                      {model.seasonById[p.joined_season_id] ? seasonLabel(model.seasonById[p.joined_season_id]) : '—'}
                    </td>
                    <td><span className={`badge ${STATUS_BADGE[st.status]}`}>{statusText(st)}</span></td>
                    <td className="num">
                      <button className="btn secondary small" onClick={() => setEditingId(p.id)}>Edit / transfer</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function QuickAdd({ api, onChanged, model, edition }) {
  const seasons = model.seasons;
  const latest = seasons[seasons.length - 1];
  const blank = { name: '', kit: '', position: 'ST', country: '', joined_season_id: latest?.id || '', scouting_id: '', ovr: '', ep: '', origin: 'academy', club: '', fee: '', moved_on: '' };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const nameRef = useRef(null);

  async function submit(e) {
    e.preventDefault();
    if (!f.name.trim()) return;
    if (Number.isNaN(parseKit(f.kit))) return setError('Kit numbers go from 1 to 99 (or leave it empty).');
    if (Number.isNaN(parseOvr(f.ovr))) return setError('An overall rating goes from 1 to 99 (or leave it empty).');
    if (f.ep && parseOvr(f.ovr) == null) return setError('Fill in his overall too — the episode is saved together with the overall when signed.');
    const regen = f.origin === 'regen';
    const fee = regen ? parseMoney(f.fee) : null;
    if (regen && !f.club.trim()) return setError('Enter the club he was bought from.');
    if (regen && Number.isNaN(fee)) return setError('Fee not understood — try e.g. 12.5m, 850k or 1200000.');
    setBusy(true);
    setError('');
    try {
      const created = await api.save('players', {
        name: capitalizeName(f.name.trim()),
        ...(parseKit(f.kit) != null ? { kit_number: parseKit(f.kit) } : {}),
        position: f.position || null,
        country: capitalizeName(f.country.trim()) || null,
        joined_season_id: f.joined_season_id || null,
        ...(f.scouting_id ? { scouting_id: f.scouting_id } : {}),
        // regens (migration 012) — only sent for a regen, so the form still works before 012
        ...(regen ? { origin: 'regen' } : {}),
        ...(edition ? { edition_id: edition.id } : {}),
      });
      // a regen is bought: his purchase goes in the transfer history
      if (regen && created?.id)
        await api.save('player_moves', {
          player_id: created.id,
          type: 'bought',
          club: f.club.trim(),
          fee: fee ?? null,
          season_id: f.joined_season_id || null,
          moved_on: f.moved_on || null,
        });
      // overall when signed (migration 011)
      if (parseOvr(f.ovr) != null && created?.id)
        await api.save('player_overalls', {
          player_id: created.id,
          season_id: f.joined_season_id || null,
          moment: 'signed',
          episode: f.ep ? Number(f.ep) : null,
          ovr: parseOvr(f.ovr),
        });
      await onChanged();
      setMsg(`Added ${capitalizeName(f.name.trim())} ✓`);
      setF((x) => ({ ...blank, position: x.position, joined_season_id: x.joined_season_id, scouting_id: x.scouting_id }));
      nameRef.current?.focus();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="row" style={{ marginBottom: 12 }}>
        <h3>Add player</h3>
        {msg && <span style={{ color: 'var(--win)', fontSize: 14 }}>{msg}</span>}
      </div>
      <div className="form-grid">
        <label>Name *<input ref={nameRef} value={f.name} onChange={(e) => { setMsg(''); setF({ ...f, name: capitalizeName(e.target.value) }); }} required /></label>
        <KitField value={f.kit} onChange={(v) => setF({ ...f, kit: v })} model={model} />
        <label>
          Position *
          <select value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} required>
            {POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>
          Country
          <input list="dl-countries" value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} autoComplete="off" />
          <datalist id="dl-countries">{COUNTRIES.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label>
          How did he join?
          <select value={f.origin} onChange={(e) => setF({ ...f, origin: e.target.value })}>
            <option value="academy">Academy</option>
            <option value="regen">Regen (bought)</option>
          </select>
        </label>
        <JoinedSelect seasons={seasons} value={f.joined_season_id} onChange={(v) => setF({ ...f, joined_season_id: v })} label={f.origin === 'regen' ? 'Bought in' : undefined} />
        {f.origin === 'regen' && (
          <>
            <label>Bought from *<input value={f.club} onChange={(e) => setF({ ...f, club: e.target.value })} autoComplete="off" /></label>
            <label>
              Transfer fee
              <input value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} placeholder="e.g. 12.5m or 850k" inputMode="decimal" />
              <span style={{ fontSize: 12, color: Number.isNaN(parseMoney(f.fee)) ? 'var(--loss)' : 'var(--muted)' }}>
                {f.fee ? (Number.isNaN(parseMoney(f.fee)) ? 'Not understood' : `= ${formatMoney(parseMoney(f.fee), model.currency)}`) : ' '}
              </span>
            </label>
            <label>Date (optional)<input type="date" value={f.moved_on} onChange={(e) => setF({ ...f, moved_on: e.target.value })} /></label>
          </>
        )}
        <ScoutingSelect model={model} value={f.scouting_id} onChange={(v) => setF({ ...f, scouting_id: v })} />
        <label>
          Overall when signed (1–99)
          <input value={f.ovr} onChange={(e) => setF({ ...f, ovr: digits(e.target.value, 2) })} placeholder="overall, e.g. 58" inputMode="numeric" />
        </label>
        <label>
          Signed in episode
          <input value={f.ep} onChange={(e) => setF({ ...f, ep: digits(e.target.value, 4) })} placeholder="episode, e.g. 12" inputMode="numeric" />
        </label>
        <label style={{ alignSelf: 'end' }}>
          <button className="btn" disabled={busy}>{busy ? 'Adding…' : 'Add player'}</button>
        </label>
      </div>
      <p className="muted" style={{ fontSize: 13, margin: '10px 0 0' }}>
        The overall (and episode) are added to his overall rating history as “When signed”. Both are optional.
      </p>
      {error && <div className="error" style={{ marginTop: 12 }}>{error}</div>}
    </form>
  );
}

function PlayerPanel({ model, player, api, onChanged, onClose }) {
  const st = model.statusById[player.id];
  const moves = model.moves.filter((mv) => mv.player_id === player.id);
  const [f, setF] = useState({
    name: player.name,
    kit: player.kit_number != null ? String(player.kit_number) : '',
    kitBy: player.kit_chosen_by || '',
    kitEp: player.kit_chosen_episode != null ? String(player.kit_chosen_episode) : '',
    position: player.position || '',
    country: player.country || '',
    joined_season_id: player.joined_season_id || '',
    scouting_id: player.scouting_id || '',
    origin: player.origin || 'academy',
  });
  const [action, setAction] = useState(null); // 'sold' | 'loan' | 'loan_return' | 'released'
  const [editingMove, setEditingMove] = useState(null); // a move from the history being edited
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function saveDetails(e) {
    e.preventDefault();
    if (Number.isNaN(parseKit(f.kit))) return setError('Kit numbers go from 1 to 99 (or leave it empty).');
    setBusy(true);
    setError('');
    try {
      const kit = parseKit(f.kit);
      const kitBy = f.kitBy.trim().slice(0, 40) || null;
      const kitEp = f.kitEp ? Number(f.kitEp) : null;
      await api.save('players', {
        id: player.id,
        name: capitalizeName(f.name.trim()),
        // only send the field when there is (or was) a number, so the form still works before migration 009
        ...(kit != null || player.kit_number != null ? { kit_number: kit } : {}),
        // who picked the number (migration 010) — only sent when filled in or previously set
        ...(kitBy || player.kit_chosen_by ? { kit_chosen_by: kitBy } : {}),
        ...(kitEp || player.kit_chosen_episode != null ? { kit_chosen_episode: kitEp } : {}),
        position: f.position || null,
        country: capitalizeName(f.country.trim()) || null,
        joined_season_id: f.joined_season_id || null,
        // scouting trip (migration 011) — only sent when set or previously set
        ...(f.scouting_id || player.scouting_id ? { scouting_id: f.scouting_id || null } : {}),
        // origin (migration 012) — only sent when changed
        ...(f.origin !== (player.origin || 'academy') ? { origin: f.origin } : {}),
      });
      await onChanged();
      setMsg('Details saved ✓');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeMove(mv) {
    if (!window.confirm(`Remove “${moveLabel(mv)}${mv.club ? ` – ${mv.club}` : ''}” from the history?`)) return;
    try {
      await api.remove('player_moves', mv.id);
      await onChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deletePlayer() {
    if (!window.confirm(`Delete ${player.name} completely? All their match stats and transfer history will be deleted too. To keep the stats, use Sell or Release instead.`)) return;
    try {
      await api.remove('players', player.id);
      await onChanged();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  }

  const actions =
    st.status === 'squad'
      ? [['sold', 'Sell'], ['loan', 'Loan out'], ['released', 'Release']]
      : st.status === 'loan'
        ? [['loan_return', 'Back from loan'], ['sold', 'Sell (permanent)'], ['released', 'Release']]
        : [['bought', 'Buy back']]; // sold or released: he can be bought back

  return (
    <>
      <div className="row" style={{ marginBottom: 16 }}>
        <button className="btn secondary small" onClick={onClose}>← All players</button>
        <span className="spacer" />
        <span className={`badge ${STATUS_BADGE[st.status]}`}>{statusText(st)}</span>
      </div>
      <h2>{player.kit_number != null && <span className="kit-no">{player.kit_number}</span>}{player.name}</h2>

      <form className="card" onSubmit={saveDetails}>
        <h3 style={{ marginBottom: 12 }}>Details</h3>
        <div className="form-grid">
          <label>Name *<input value={f.name} onChange={(e) => setF({ ...f, name: capitalizeName(e.target.value) })} required /></label>
          <KitField value={f.kit} onChange={(v) => setF({ ...f, kit: v })} model={model} exceptId={player.id} />
          <label>
            Number picked by
            <input value={f.kitBy} onChange={(e) => setF({ ...f, kitBy: e.target.value })} placeholder="viewer name, e.g. @username" maxLength={40} autoComplete="off" />
          </label>
          <label>
            In episode
            <input value={f.kitEp} onChange={(e) => setF({ ...f, kitEp: e.target.value.replace(/[^0-9]/g, '').slice(0, 4) })} placeholder="e.g. 12" inputMode="numeric" />
          </label>
          <label>
            Position
            <select value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })}>
              <option value="">—</option>
              {POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label>
            Country
            <input list="dl-countries2" value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} autoComplete="off" />
            <datalist id="dl-countries2">{COUNTRIES.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          <JoinedSelect seasons={model.seasons} value={f.joined_season_id} onChange={(v) => setF({ ...f, joined_season_id: v })} />
          <ScoutingSelect model={model} value={f.scouting_id} onChange={(v) => setF({ ...f, scouting_id: v })} />
          <label>
            Origin
            <select value={f.origin} onChange={(e) => setF({ ...f, origin: e.target.value })}>
              <option value="academy">Academy</option>
              <option value="regen">Regen</option>
            </select>
          </label>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn" disabled={busy}>Save details</button>
          {msg && <span style={{ color: 'var(--win)', fontSize: 14 }}>{msg}</span>}
        </div>
      </form>

      <OverallsCard model={model} player={player} api={api} onChanged={onChanged} />

      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ marginBottom: 12 }}>Transfers &amp; loans</h3>
        {(st.status === 'sold' || st.status === 'released') && (
          <p className="muted" style={{ margin: '0 0 10px', fontSize: 14 }}>
            {player.name} has {st.status === 'sold' ? `been sold${st.move?.club ? ` to ${st.move.club}` : ''}` : 'been released'}. Buy him back, or remove that entry from the history below to undo it.
          </p>
        )}
        {actions.length > 0 ? (
          <div className="row">
            {actions.map(([type, label]) => (
              <button key={type} type="button" className={`btn ${action === type ? '' : 'secondary'} small`} onClick={() => { setEditingMove(null); setAction(action === type ? null : type); }}>
                {label}
              </button>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            {player.name} has {st.status === 'sold' ? 'been sold' : 'been released'}. To undo, remove that entry from the history below.
          </p>
        )}

        {action && (
          <MoveForm
            key={action}
            type={action}
            model={model}
            player={player}
            lastLoanClub={st.status === 'loan' || st.status === 'sold' ? st.move?.club : ''}
            leftMove={st.status === 'sold' || st.status === 'released' ? st.move : null}
            api={api}
            onDone={async (text) => {
              await onChanged();
              setAction(null);
              setMsg(text);
            }}
            onCancel={() => setAction(null)}
          />
        )}

        {editingMove && (
          <MoveForm
            key={`edit-${editingMove.id}`}
            type={editingMove.type}
            initial={editingMove}
            model={model}
            player={player}
            api={api}
            onDone={async (text) => {
              await onChanged();
              setEditingMove(null);
              setMsg(text);
            }}
            onCancel={() => setEditingMove(null)}
          />
        )}

        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table>
            <thead><tr><th>Season</th><th>Date</th><th>What</th><th>Club</th><th className="num">Fee</th><th>Notes</th><th></th></tr></thead>
            <tbody>
              {moves.length === 0 && <tr><td colSpan={7} className="muted">No transfers or loans yet — academy player since day one.</td></tr>}
              {[...moves].reverse().map((mv) => (
                <tr key={mv.id} style={editingMove?.id === mv.id ? { background: 'var(--surface-2)' } : undefined}>
                  <td>{mv.season ? seasonLabel(mv.season) : '—'}</td>
                  <td className="muted">{mv.moved_on || '—'}</td>
                  <td style={{ fontWeight: 600 }}>{moveLabel(mv)}{mv.loan_length ? <span className="muted" style={{ fontWeight: 400 }}> · {loanLengthLabel(mv.loan_length)}</span> : null}</td>
                  <td>{mv.club || '—'}</td>
                  <td className="num">{moveFee(mv) != null ? formatMoney(moveFee(mv), model.currency) : '—'}</td>
                  <td className="muted" style={{ whiteSpace: 'normal' }}>{mv.notes || ''}</td>
                  <td className="num" style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn secondary small" onClick={() => { setAction(null); setMsg(''); setEditingMove(mv); }}>Edit</button>{' '}
                    <button className="btn danger small" onClick={() => removeMove(mv)} aria-label="Remove">✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {error && <div className="error" style={{ marginTop: 16 }}>{error}</div>}

      <div style={{ marginTop: 24 }}>
        <button className="btn danger small" onClick={deletePlayer}>Delete player completely</button>
      </div>
    </>
  );
}

const MOVE_COPY = {
  sold: { title: 'Sell player', club: 'Sold to *', fee: 'Transfer fee', button: 'Confirm sale' },
  loan: { title: 'Loan out', club: 'Loaned to *', fee: null, button: 'Confirm loan' },
  loan_return: { title: 'Back from loan', club: 'Returning from', fee: null, button: 'Confirm return' },
  released: { title: 'Release player', club: 'Joined (optional)', fee: null, button: 'Confirm release' },
  bought: { title: 'Buy back', club: 'Bought from *', fee: 'Transfer fee', button: 'Confirm purchase' },
};

// New move (type from the button) or, with `initial`, editing a move from the history.
function MoveForm({ type: type0, initial = null, model, player, lastLoanClub, leftMove = null, api, onDone, onCancel }) {
  const editing = !!initial;
  const [type, setType] = useState(type0);
  const copy = MOVE_COPY[type];
  const latest = model.seasons[model.seasons.length - 1];
  const [f, setF] = useState(
    editing
      ? {
          season_id: initial.season_id || '',
          moved_on: initial.moved_on || '',
          club: initial.club || '',
          fee: initial.fee != null && initial.fee !== '' ? String(Number(initial.fee)) : '',
          loan_length: initial.loan_length || '',
          notes: initial.notes || '',
        }
      : {
          season_id: latest?.id || '',
          moved_on: '',
          club: type0 === 'loan_return' || type0 === 'bought' ? lastLoanClub || '' : '',
          fee: '',
          loan_length: '',
          notes: '',
        }
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fee = copy.fee ? parseMoney(f.fee) : null;
  const feeInvalid = copy.fee && Number.isNaN(fee);

  async function submit(e) {
    e.preventDefault();
    if ((type === 'sold' || type === 'loan' || type === 'bought') && !f.club.trim()) return setError('Enter the club.');
    // a buy-back can't be before he left
    if (type === 'bought' && leftMove) {
      const chosen = model.seasonById[f.season_id];
      if (chosen && leftMove.season && chosen.number < leftMove.season.number)
        return setError(`He left in ${seasonLabel(leftMove.season)} — the buy-back can't be in an earlier season.`);
      if (f.moved_on && leftMove.moved_on && f.moved_on < leftMove.moved_on)
        return setError(`He left on ${leftMove.moved_on} — the buy-back can't be earlier.`);
    }
    if (feeInvalid) return setError('Fee not understood — try e.g. 12.5m, 850k or 1200000.');
    setBusy(true);
    setError('');
    try {
      const loanLength = type === 'loan' ? f.loan_length || null : null;
      await api.save('player_moves', {
        ...(editing ? { id: initial.id } : { player_id: player.id }),
        type,
        club: f.club.trim() || null,
        fee: fee ?? null,
        season_id: f.season_id || null,
        moved_on: f.moved_on || null,
        // loan length (migration 011): only sent when set, or to clear an old value
        ...(loanLength || initial?.loan_length ? { loan_length: loanLength } : {}),
        notes: f.notes.trim() || null,
      });
      await onDone(editing ? `${MOVE_LABEL[type]}: changes saved ✓` : `${copy.title}: saved ✓`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="move-form">
      <h3 style={{ marginBottom: 12 }}>{editing ? `Edit ${MOVE_LABEL[type].toLowerCase()}` : copy.title}: {player.name}</h3>
      <div className="form-grid">
        {editing && (
          <label>
            What
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {Object.keys(MOVE_COPY).map((t) => <option key={t} value={t}>{MOVE_LABEL[t]}</option>)}
            </select>
          </label>
        )}
        <label>
          Season
          <select value={f.season_id} onChange={(e) => setF({ ...f, season_id: e.target.value })}>
            <option value="">—</option>
            {[...model.seasons].reverse().map((s) => <option key={s.id} value={s.id}>{seasonLabel(s)}</option>)}
          </select>
        </label>
        <label>Date (optional)<input type="date" value={f.moved_on} onChange={(e) => setF({ ...f, moved_on: e.target.value })} /></label>
        <label>{copy.club}<input value={f.club} onChange={(e) => setF({ ...f, club: e.target.value })} autoFocus /></label>
        {copy.fee && (
          <label>
            {copy.fee}
            <input value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} placeholder="e.g. 12.5m or 850k" inputMode="decimal" />
            <span style={{ fontSize: 12, color: feeInvalid ? 'var(--loss)' : 'var(--muted)' }}>
              {f.fee ? (feeInvalid ? 'Not understood' : `= ${formatMoney(fee, model.currency)}`) : ' '}
            </span>
          </label>
        )}
        {type === 'loan' && (
          <label>
            Loan length
            <select value={f.loan_length} onChange={(e) => setF({ ...f, loan_length: e.target.value })}>
              <option value="">—</option>
              {LOAN_LENGTHS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
          </label>
        )}
        <label className="wide">Notes<input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="e.g. release clause, loan until end of season…" /></label>
      </div>
      {error && <div className="error" style={{ marginTop: 12 }}>{error}</div>}
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : copy.button}</button>
        <button type="button" className="btn secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

// Overall rating over time: when signed, start / during / end of every season
function OverallsCard({ model, player, api, onChanged }) {
  const history = model.overallsByPlayer[player.id] || [];
  const latest = model.seasons[model.seasons.length - 1];
  const blank = { id: null, season_id: latest?.id || '', moment: history.length ? 'during' : 'signed', episode: '', ovr: '' };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  async function submit(e) {
    e.preventDefault();
    const ovr = parseOvr(f.ovr);
    if (ovr == null || Number.isNaN(ovr)) return setError('Enter an overall from 1 to 99.');
    setBusy(true);
    setError('');
    try {
      await api.save('player_overalls', {
        ...(f.id ? { id: f.id } : { player_id: player.id }),
        season_id: f.season_id || null,
        moment: f.moment,
        episode: f.episode ? Number(f.episode) : null,
        ovr,
      });
      await onChanged();
      setMsg(f.id ? 'Overall updated ✓' : `Overall ${ovr} added ✓`);
      setF({ ...blank, season_id: f.season_id, moment: f.moment === 'signed' || f.moment === 'start' ? 'during' : f.moment });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(o) {
    if (!window.confirm(`Remove overall ${o.ovr} (${o.season ? seasonLabel(o.season) : 'no season'}, ${momentLabel(o.moment)})?`)) return;
    try {
      await api.remove('player_overalls', o.id);
      await onChanged();
      if (f.id === o.id) setF(blank);
    } catch (err) {
      setError(err.message);
    }
  }

  const edit = (o) => {
    setMsg('');
    setF({ id: o.id, season_id: o.season_id || '', moment: o.moment, episode: o.episode != null ? String(o.episode) : '', ovr: String(o.ovr) });
  };

  return (
    <form className="card" style={{ marginTop: 16 }} onSubmit={submit}>
      <div className="row" style={{ marginBottom: 12 }}>
        <h3>Overall rating</h3>
        {msg && <span style={{ color: 'var(--win)', fontSize: 14 }}>{msg}</span>}
      </div>
      <div className="form-grid">
        <label>
          Season
          <select value={f.season_id} onChange={(e) => setF({ ...f, season_id: e.target.value })}>
            <option value="">—</option>
            {[...model.seasons].reverse().map((s) => <option key={s.id} value={s.id}>{seasonLabel(s)}</option>)}
          </select>
        </label>
        <label>
          When
          <select value={f.moment} onChange={(e) => setF({ ...f, moment: e.target.value })}>
            {OVR_MOMENTS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </label>
        <label>
          Episode (optional)
          <input value={f.episode} onChange={(e) => setF({ ...f, episode: digits(e.target.value, 4) })} placeholder="e.g. 18" inputMode="numeric" />
        </label>
        <label>
          Overall *
          <input value={f.ovr} onChange={(e) => setF({ ...f, ovr: digits(e.target.value, 2) })} placeholder="e.g. 64" inputMode="numeric" />
        </label>
        <div className="row" style={{ gap: 8, alignSelf: 'end' }}>
          <button className="btn" disabled={busy}>{f.id ? 'Save overall' : 'Add overall'}</button>
          {f.id && <button type="button" className="btn secondary" onClick={() => setF(blank)}>Cancel</button>}
        </div>
      </div>
      {error && <div className="error" style={{ marginTop: 12 }}>{error}</div>}
      <div className="table-wrap" style={{ marginTop: 16 }}>
        <table>
          <thead><tr><th>Season</th><th>When</th><th className="num">Episode</th><th className="num">Overall</th><th className="num">+/−</th><th></th></tr></thead>
          <tbody>
            {history.length === 0 && <tr><td colSpan={6} className="muted">No overall ratings yet.</td></tr>}
            {[...history].reverse().map((o, i, arr) => {
              const prev = arr[i + 1];
              const d = prev ? o.ovr - prev.ovr : null;
              return (
                <tr key={o.id} className={f.id === o.id ? 'editing' : ''}>
                  <td>{o.season ? seasonLabel(o.season) : '—'}</td>
                  <td>{momentLabel(o.moment)}</td>
                  <td className="num muted">{o.episode ?? '—'}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{o.ovr}</td>
                  <td className="num" style={{ color: d > 0 ? 'var(--win)' : d < 0 ? 'var(--loss)' : 'var(--muted)' }}>{d == null ? '' : d > 0 ? `+${d}` : d}</td>
                  <td className="num" style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn secondary small" onClick={() => edit(o)}>Edit</button>{' '}
                    <button type="button" className="btn danger small" onClick={() => remove(o)} aria-label="Remove">✕</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </form>
  );
}

function JoinedSelect({ seasons, value, onChange, label = 'Joined the first team' }) {
  return (
    <label>
      {label}
      <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {[...seasons].reverse().map((s) => <option key={s.id} value={s.id}>{seasonLabel(s)}</option>)}
      </select>
    </label>
  );
}
