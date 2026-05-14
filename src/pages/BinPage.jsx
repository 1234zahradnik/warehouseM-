import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { ref, onValue, runTransaction, push, update, serverTimestamp } from 'firebase/database'
import { db } from '../firebaseConfig.js'
import { deriveStatus, statusLabel, COUNT_MODE, VISUAL_MODE } from '../lib/status.js'
import { ensureUser } from '../lib/session.js'
import { useDbValue } from '../lib/useDbValue.js'

// BinPage — read a single bin's location + inventory + (linked) item, let the
// worker adjust qty (count mode) or status (visual mode), and append a row to
// /transactions for the audit log.
//
// URL: /bin?id=A-01-03-B
// All reads are live (onValue) so two phones updating the same bin reflect
// each other within a couple of seconds.

export default function BinPage() {
  const [params] = useSearchParams()
  const binId = params.get('id') || ''

  const [location, setLocation] = useState(null)   // /locations/<binId>
  const [inv, setInv] = useState(null)             // /inventory/<binId>
  const [item, setItem] = useState(null)           // /items/<item_id>
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  // Subscribe to location + inventory. Item subscription depends on inv.item_id
  // so it's a second effect below.
  useEffect(() => {
    if (!binId) { setLoading(false); return }
    setLoading(true)
    setError('')

    const offLoc = onValue(
      ref(db, `locations/${binId}`),
      (snap) => setLocation(snap.val()),
      (err) => setError(err.message),
    )
    const offInv = onValue(
      ref(db, `inventory/${binId}`),
      (snap) => { setInv(snap.val()); setLoading(false) },
      (err) => { setError(err.message); setLoading(false) },
    )
    return () => { offLoc(); offInv() }
  }, [binId])

  useEffect(() => {
    if (!inv?.item_id) { setItem(null); return }
    const off = onValue(ref(db, `items/${inv.item_id}`), (snap) => setItem(snap.val()))
    return off
  }, [inv?.item_id])

  const mode = useMemo(
    () => inv?.tracking_mode || item?.tracking_mode || COUNT_MODE,
    [inv?.tracking_mode, item?.tracking_mode],
  )
  const status = useMemo(() => deriveStatus({ item, inv }), [item, inv])

  // ---------- Writers ----------

  async function applyCountChange(delta, absolute = null) {
    if (!binId) return
    setBusy(true)
    setError('')
    const user = ensureUser()
    const invRef = ref(db, `inventory/${binId}`)

    let resultQty = 0
    let actionLabel = 'adjust'

    try {
      // Use a transaction so two phones can't race past each other and double-count.
      const { snapshot } = await runTransaction(invRef, (cur) => {
        const base = cur || {}
        const prevQty = Number(base.qty ?? 0)
        const nextQty = absolute != null ? Math.max(0, Math.floor(absolute)) : Math.max(0, prevQty + delta)
        resultQty = nextQty
        actionLabel = absolute != null ? 'set' : delta > 0 ? 'receive' : 'issue'
        return {
          ...base,
          qty: nextQty,
          tracking_mode: COUNT_MODE,
          last_updated: new Date().toISOString(),
          last_updated_by: user,
        }
      })
      if (!snapshot.exists()) throw new Error('inventory write returned empty snapshot')

      const qtyChange = absolute != null
        ? resultQty - Number(inv?.qty ?? 0)
        : delta

      await logTxn({
        location_id: binId,
        item_id: inv?.item_id || null,
        action: actionLabel,
        qty_change: qtyChange,
        qty_after: resultQty,
        user,
        note: note.trim(),
      })
      setNote('')
    } catch (e) {
      setError(e.message || String(e))
    } finally {
      setBusy(false)
    }
  }

  async function setVisualStatus(next) {
    // next: 'full' | 'partial' | 'empty'
    if (!binId) return
    setBusy(true)
    setError('')
    const user = ensureUser()
    try {
      await update(ref(db, `inventory/${binId}`), {
        status: next,
        tracking_mode: VISUAL_MODE,
        last_updated: new Date().toISOString(),
        last_updated_by: user,
      })
      await logTxn({
        location_id: binId,
        item_id: inv?.item_id || null,
        action: `status:${next}`,
        qty_change: 0,
        qty_after: null,
        user,
        note: note.trim(),
      })
      setNote('')
    } catch (e) {
      setError(e.message || String(e))
    } finally {
      setBusy(false)
    }
  }

  async function logTxn(payload) {
    // /transactions is append-only — push() gives us a unique server-side key.
    const txnRef = push(ref(db, 'transactions'))
    await update(txnRef, {
      ...payload,
      timestamp: new Date().toISOString(),
      server_ts: serverTimestamp(),
    })
  }

  // ---------- Render ----------

  if (!binId) {
    return (
      <div className="stack">
        <div className="banner banner--warn">No bin specified. Scan a QR code or go to <Link to="/scan">/scan</Link>.</div>
      </div>
    )
  }

  if (loading) {
    return <div className="muted">Loading bin {binId}…</div>
  }

  return (
    <div className="stack">
      <div className="page-title">
        <h1>BIN</h1>
        <span className="sub mono-id">{binId}</span>
      </div>

      {error && <div className="banner banner--err">ERR: {error}</div>}

      {/* Location */}
      <div className="card">
        <div className="card__label">Location</div>
        <div className="card__value">{location?.label || formatBinLabel(binId)}</div>
      </div>

      {/* Item */}
      <div className="card">
        <div className="card__label">Item</div>
        {item ? (
          <>
            <div className="card__value">{item.name}</div>
            <div className="dim" style={{ fontSize: 13, marginTop: 4 }}>
              {item.part_number || '—'} · {item.category || 'uncategorized'} · unit: {item.unit || 'each'}
            </div>
            {(item.min_qty != null || item.max_qty != null) && (
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                min {item.min_qty ?? '—'} / max {item.max_qty ?? '—'}
              </div>
            )}
            <AssignItem binId={binId} currentItemId={inv?.item_id || ''} compact />
          </>
        ) : inv?.item_id ? (
          <>
            <div className="muted">Item {inv.item_id} (not found in /items)</div>
            <AssignItem binId={binId} currentItemId={inv?.item_id || ''} />
          </>
        ) : (
          <>
            <div className="muted" style={{ marginBottom: 8 }}>No item assigned to this position yet.</div>
            <AssignItem binId={binId} currentItemId="" />
          </>
        )}
      </div>

      {/* Status + qty hero */}
      <div className="card">
        <div className="row row--between">
          <span className="card__label">Status</span>
          <StatusChip status={status} />
        </div>
        {mode === COUNT_MODE ? (
          <div className="card__hero mono-id">{Number(inv?.qty ?? 0)}<span style={{ fontSize: 16, marginLeft: 8, color: 'var(--text-muted)' }}>{item?.unit || ''}</span></div>
        ) : (
          <div className="card__hero" style={{ fontSize: 28 }}>{statusLabel(status)}</div>
        )}
        <div className="muted" style={{ fontSize: 12 }}>
          {inv?.last_updated ? `Updated ${formatWhen(inv.last_updated)} by ${inv.last_updated_by || '—'}` : 'Never updated'}
        </div>
      </div>

      {/* Note */}
      <div>
        <div className="label-row"><span>Note (optional)</span><span>{note.length}/200</span></div>
        <textarea
          className="textarea"
          placeholder="e.g. used on blowmolder PM"
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {/* Actions */}
      {mode === COUNT_MODE ? (
        <CountActions busy={busy} qty={Number(inv?.qty ?? 0)} onDelta={applyCountChange} onSet={(n) => applyCountChange(0, n)} />
      ) : (
        <VisualActions busy={busy} current={inv?.status} onSet={setVisualStatus} />
      )}

      <div style={{ marginTop: 24 }}>
        <Link to="/" className="btn btn--ghost" style={{ textDecoration: 'none' }}>← Back to map</Link>
      </div>
    </div>
  )
}

function CountActions({ busy, qty, onDelta, onSet }) {
  const [setVal, setSetVal] = useState('')
  return (
    <div className="stack">
      <div className="btn-row">
        <button className="btn btn--big" disabled={busy} onClick={() => onDelta(-1)}>−1</button>
        <button className="btn btn--big" disabled={busy} onClick={() => onDelta(+1)}>+1</button>
      </div>
      <div className="row">
        <input
          className="input"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="Set count to…"
          value={setVal}
          onChange={(e) => setSetVal(e.target.value.replace(/[^0-9]/g, ''))}
        />
        <button
          className="btn btn--primary"
          disabled={busy || setVal === ''}
          onClick={() => { onSet(Number(setVal)); setSetVal('') }}
        >SET</button>
      </div>
      <div className="muted" style={{ fontSize: 12 }}>Current: {qty}</div>
    </div>
  )
}

function VisualActions({ busy, current, onSet }) {
  return (
    <div className="btn-row">
      <button
        className={`btn btn--big btn--ok ${current === 'full' ? 'is-active' : ''}`}
        disabled={busy}
        onClick={() => onSet('full')}
      >FULL</button>
      <button
        className={`btn btn--big btn--low ${current === 'partial' ? 'is-active' : ''}`}
        disabled={busy}
        onClick={() => onSet('partial')}
      >PARTIAL</button>
      <button
        className={`btn btn--big btn--out ${current === 'empty' ? 'is-active' : ''}`}
        disabled={busy}
        onClick={() => onSet('empty')}
      >EMPTY</button>
    </div>
  )
}

function StatusChip({ status }) {
  return <span className={`chip chip--${status}`}>{statusLabel(status)}</span>
}

// AssignItem — small dropdown that lets you put an item into this position
// (or change/clear the current one) without leaving the bin page. The dropdown
// lists every item in /items.
function AssignItem({ binId, currentItemId, compact = false }) {
  const items = useDbValue('items')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const options = useMemo(
    () => Object.entries(items.value || {})
      .map(([id, it]) => ({ id, label: `${it.name}${it.part_number ? ' · ' + it.part_number : ''}` }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    [items.value],
  )

  async function pick(newId) {
    setBusy(true); setErr('')
    try {
      await update(ref(db, `inventory/${binId}`), { item_id: newId || null })
      setOpen(false)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (compact && !open) {
    return (
      <button
        className="btn btn--ghost"
        onClick={() => setOpen(true)}
        style={{ marginTop: 8, minHeight: 36, padding: '0 12px', fontSize: 12 }}
      >CHANGE ITEM</button>
    )
  }

  return (
    <div className="stack" style={{ marginTop: 8 }}>
      <select
        className="input"
        value={currentItemId}
        disabled={busy}
        onChange={(e) => pick(e.target.value)}
      >
        <option value="">— no item —</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      {err && <div className="banner banner--err">{err}</div>}
      {compact && (
        <button
          className="btn btn--ghost"
          onClick={() => setOpen(false)}
          style={{ minHeight: 36, padding: '0 12px', fontSize: 12 }}
        >DONE</button>
      )}
    </div>
  )
}

function formatBinLabel(binId) {
  // Fallback when /locations/<binId> hasn't been seeded yet. Pretty-print the ID
  // structure so the bin page is still useful.
  const m = /^([^-]+)-([^-]+)-([^-]+)-([^-]+)$/.exec(binId)
  if (!m) return binId
  const [, zone, aisle, rack, bin] = m
  return `Zone ${zone} / Aisle ${aisle} / Rack ${rack} / Bin ${bin}`
}

function formatWhen(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString()
}
