import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ref, runTransaction, push, update, serverTimestamp } from 'firebase/database'
import { db } from '../firebaseConfig.js'
import { useDbValue } from '../lib/useDbValue.js'
import { deriveStatus, statusLabel, COUNT_MODE } from '../lib/status.js'
import { ensureUser } from '../lib/session.js'

// AlertsPage — every bin currently flagged LOW or OUT, worst first, with a
// quick +1 button for count-mode bins so a worker can bump a known shortage
// from one place without scanning.

export default function AlertsPage() {
  const items = useDbValue('items')
  const inv = useDbValue('inventory')
  const locations = useDbValue('locations')

  const rows = useMemo(() => {
    const result = []
    const itemsMap = items.value || {}
    const locMap = locations.value || {}
    for (const [binId, invRow] of Object.entries(inv.value || {})) {
      const item = invRow?.item_id ? itemsMap[invRow.item_id] : null
      const status = deriveStatus({ item, inv: invRow })
      if (status !== 'out' && status !== 'low') continue
      result.push({
        binId,
        invRow,
        item,
        loc: locMap[binId],
        status,
      })
    }
    // OUT before LOW. Within each, sort by "how starved" (lower ratio worse).
    return result.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'out' ? -1 : 1
      const ar = ratio(a)
      const br = ratio(b)
      return ar - br
    })
  }, [items.value, inv.value, locations.value])

  return (
    <div className="stack">
      <div className="page-title">
        <h1>ALERTS</h1>
        <span className="sub">{rows.length} bin{rows.length === 1 ? '' : 's'} need attention</span>
      </div>

      {(items.loading || inv.loading) && <div className="muted">Loading…</div>}
      {items.error && <div className="banner banner--err">{items.error}</div>}
      {inv.error && <div className="banner banner--err">{inv.error}</div>}

      {!inv.loading && rows.length === 0 && (
        <div className="banner banner--info">All bins look fine. Nothing low, nothing out.</div>
      )}

      <div className="stack">
        {rows.map((r) => <AlertRow key={r.binId} {...r} />)}
      </div>
    </div>
  )
}

function ratio({ item, invRow }) {
  // For count items: qty / min_qty (0 means dead empty, worst). For visual:
  // empty < partial. Anything else returns 1 so it stays at the bottom.
  if (!item) return 1
  if ((item.tracking_mode || COUNT_MODE) === COUNT_MODE) {
    const min = Number(item.min_qty ?? 0)
    if (min <= 0) return 1
    return Number(invRow.qty ?? 0) / min
  }
  return invRow.status === 'empty' ? 0 : invRow.status === 'partial' ? 0.5 : 1
}

function AlertRow({ binId, invRow, item, loc, status }) {
  const mode = item?.tracking_mode || invRow?.tracking_mode || COUNT_MODE

  async function bumpUp() {
    const user = ensureUser()
    const invRef = ref(db, `inventory/${binId}`)
    let next = 0
    await runTransaction(invRef, (cur) => {
      const base = cur || {}
      next = Math.max(0, Number(base.qty ?? 0) + 1)
      return {
        ...base,
        qty: next,
        tracking_mode: COUNT_MODE,
        last_updated: new Date().toISOString(),
        last_updated_by: user,
      }
    })
    const txnRef = push(ref(db, 'transactions'))
    await update(txnRef, {
      location_id: binId,
      item_id: invRow?.item_id || null,
      action: 'receive',
      qty_change: 1,
      qty_after: next,
      user,
      note: 'quick +1 from alerts',
      timestamp: new Date().toISOString(),
      server_ts: serverTimestamp(),
    })
  }

  return (
    <div className="card">
      <div className="row row--between" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <span className={`chip chip--${status}`}>{statusLabel(status)}</span>
            <Link to={`/bin?id=${encodeURIComponent(binId)}`} className="mono-id" style={{ textDecoration: 'none' }}>{binId}</Link>
          </div>
          <div className="card__value" style={{ marginTop: 6 }}>{item?.name || (invRow?.item_id ? `(${invRow.item_id})` : '—')}</div>
          <div className="dim" style={{ fontSize: 12, marginTop: 2 }}>
            {loc?.label || '—'}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            {mode === COUNT_MODE
              ? `qty ${Number(invRow.qty ?? 0)} · min ${item?.min_qty ?? '—'}`
              : `state: ${(invRow.status || 'unknown').toUpperCase()}`}
          </div>
        </div>
        {mode === COUNT_MODE && (
          <button className="btn btn--primary" onClick={bumpUp} title="Quick +1">+1</button>
        )}
      </div>
    </div>
  )
}
