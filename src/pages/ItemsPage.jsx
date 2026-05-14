import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDbValue } from '../lib/useDbValue.js'
import { deriveStatus, statusLabel, COUNT_MODE } from '../lib/status.js'

// ItemsPage — searchable list of every part in /items, with the locations
// each part lives in rolled up. Live-updated via onValue.

export default function ItemsPage() {
  const items = useDbValue('items')
  const inv = useDbValue('inventory')

  const [q, setQ] = useState('')
  const [category, setCategory] = useState('') // '' = all

  const itemsList = useMemo(() => Object.entries(items.value || {}), [items.value])
  const invList = useMemo(() => Object.entries(inv.value || {}), [inv.value])

  const categories = useMemo(() => {
    const set = new Set()
    for (const [, it] of itemsList) if (it.category) set.add(it.category)
    return Array.from(set).sort()
  }, [itemsList])

  // Group inventory rows by item_id for O(1) lookup per item.
  const invByItem = useMemo(() => {
    const map = new Map()
    for (const [binId, row] of invList) {
      if (!row?.item_id) continue
      if (!map.has(row.item_id)) map.set(row.item_id, [])
      map.get(row.item_id).push({ binId, ...row })
    }
    return map
  }, [invList])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return itemsList
      .filter(([, it]) => !category || it.category === category)
      .filter(([id, it]) => {
        if (!needle) return true
        return (
          id.toLowerCase().includes(needle) ||
          (it.name || '').toLowerCase().includes(needle) ||
          (it.part_number || '').toLowerCase().includes(needle) ||
          (it.vendor || '').toLowerCase().includes(needle)
        )
      })
      .sort((a, b) => (a[1].name || '').localeCompare(b[1].name || ''))
  }, [itemsList, q, category])

  return (
    <div className="stack">
      <div className="page-title">
        <h1>ITEMS</h1>
        <span className="sub">{itemsList.length} total</span>
      </div>

      <input
        className="input"
        placeholder="Search name, part #, vendor…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      {categories.length > 0 && (
        <div className="btn-row" style={{ flexWrap: 'wrap' }}>
          <button
            className={`btn ${category === '' ? 'btn--primary' : ''}`}
            onClick={() => setCategory('')}
            style={{ minHeight: 40, padding: '0 12px', fontSize: 12 }}
          >ALL</button>
          {categories.map((c) => (
            <button
              key={c}
              className={`btn ${category === c ? 'btn--primary' : ''}`}
              onClick={() => setCategory(c)}
              style={{ minHeight: 40, padding: '0 12px', fontSize: 12 }}
            >{c.toUpperCase()}</button>
          ))}
        </div>
      )}

      {items.loading && <div className="muted">Loading items…</div>}
      {items.error && <div className="banner banner--err">{items.error}</div>}

      {!items.loading && filtered.length === 0 && (
        <div className="muted">No items match.</div>
      )}

      <div className="stack">
        {filtered.map(([id, it]) => {
          const rows = invByItem.get(id) || []
          return <ItemCard key={id} id={id} item={it} rows={rows} />
        })}
      </div>
    </div>
  )
}

function ItemCard({ id, item, rows }) {
  const mode = item.tracking_mode || COUNT_MODE
  const totalQty = mode === COUNT_MODE
    ? rows.reduce((sum, r) => sum + Number(r.qty ?? 0), 0)
    : null

  const statuses = rows.map((r) => deriveStatus({ item, inv: r }))
  const counts = statuses.reduce((acc, s) => ({ ...acc, [s]: (acc[s] || 0) + 1 }), {})

  return (
    <div className="card">
      <div className="row row--between" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <div className="card__value">{item.name}</div>
          <div className="dim" style={{ fontSize: 12, marginTop: 4 }}>
            {item.part_number || '—'} · {item.category || 'uncategorized'} · {item.vendor || 'no vendor'}
          </div>
        </div>
        {mode === COUNT_MODE && (
          <div style={{ textAlign: 'right', marginLeft: 12 }}>
            <div className="muted" style={{ fontSize: 11, textTransform: 'uppercase' }}>Total</div>
            <div className="mono-id" style={{ fontSize: 22 }}>{totalQty}<span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 4 }}>{item.unit || ''}</span></div>
          </div>
        )}
      </div>

      <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-muted)' }}>
        {rows.length === 0 ? 'Not stocked in any bin' : `${rows.length} location${rows.length === 1 ? '' : 's'}`}
        {counts.out  ? ` · ${counts.out} out`  : ''}
        {counts.low  ? ` · ${counts.low} low`  : ''}
        {counts.ok   ? ` · ${counts.ok} ok`    : ''}
      </div>

      {rows.length > 0 && (
        <div className="btn-row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
          {rows
            .slice()
            .sort((a, b) => a.binId.localeCompare(b.binId))
            .map((r) => {
              const status = deriveStatus({ item, inv: r })
              return (
                <Link
                  key={r.binId}
                  to={`/bin?id=${encodeURIComponent(r.binId)}`}
                  className={`chip chip--${status}`}
                  style={{ textDecoration: 'none' }}
                  title={mode === COUNT_MODE ? `qty ${r.qty ?? 0}` : statusLabel(status)}
                >
                  {r.binId}{mode === COUNT_MODE ? ` · ${r.qty ?? 0}` : ''}
                </Link>
              )
            })}
        </div>
      )}
    </div>
  )
}
