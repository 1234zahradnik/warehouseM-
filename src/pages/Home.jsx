import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useDbValue } from '../lib/useDbValue.js'
import { deriveStatus, COUNT_MODE } from '../lib/status.js'

// Home — aerial warehouse view. Each aisle is a block: a row of side-A cells,
// a striped "walkway" divider, then a row of side-B cells. Cells are labeled
// "1A", "1B", etc. Tap a cell → that bin's page.
//
// Layout is derived from /locations: aisle = loc.aisle, position = loc.rack,
// side = loc.bin. Add or remove a location and the map updates itself.

export default function Home() {
  const items = useDbValue('items')
  const inv = useDbValue('inventory')
  const locations = useDbValue('locations')

  // aisleId → { A: [...positions], B: [...positions] }
  const grid = useMemo(() => {
    const itemsMap = items.value || {}
    const invMap = inv.value || {}
    const aisles = new Map()
    for (const [binId, loc] of Object.entries(locations.value || {})) {
      const aisle = loc?.aisle ?? '??'
      const pos = loc?.rack ?? '??'
      const side = (loc?.bin || 'A').toUpperCase()
      const invRow = invMap[binId] || null
      const item = invRow?.item_id ? itemsMap[invRow.item_id] : null
      const status = deriveStatus({ item, inv: invRow })

      if (!aisles.has(aisle)) aisles.set(aisle, { A: [], B: [] })
      const sideArr = aisles.get(aisle)[side] || (aisles.get(aisle)[side] = [])
      sideArr.push({ binId, pos, side, invRow, item, status })
    }
    for (const sides of aisles.values()) {
      for (const k of Object.keys(sides)) {
        sides[k].sort((a, b) => String(a.pos).localeCompare(String(b.pos)))
      }
    }
    return Array.from(aisles.entries()).sort(([a], [b]) => {
      const an = Number(a), bn = Number(b)
      if (Number.isFinite(an) && Number.isFinite(bn)) return an - bn
      return String(a).localeCompare(String(b))
    })
  }, [items.value, inv.value, locations.value])

  const loading = items.loading || inv.loading || locations.loading

  const tally = useMemo(() => {
    const t = { ok: 0, low: 0, out: 0, unassigned: 0, total: 0 }
    for (const [, sides] of grid) {
      for (const s of Object.values(sides)) {
        for (const c of s) {
          t.total += 1
          t[c.status] = (t[c.status] || 0) + 1
        }
      }
    }
    return t
  }, [grid])

  return (
    <div className="stack">
      <div className="page-title">
        <h1>WAREHOUSE MAP</h1>
        <span className="sub">{tally.total} position{tally.total === 1 ? '' : 's'}</span>
      </div>

      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="chip chip--ok">{tally.ok} OK</span>
        <span className="chip chip--low">{tally.low} LOW</span>
        <span className="chip chip--out">{tally.out} OUT</span>
        <span className="chip chip--unassigned">{tally.unassigned} EMPTY</span>
        <Link to="/scan" className="btn btn--primary" style={{ marginLeft: 'auto', minHeight: 40, padding: '0 14px', fontSize: 13, textDecoration: 'none' }}>SCAN</Link>
      </div>

      {loading && <div className="muted">Loading map…</div>}
      {!loading && grid.length === 0 && (
        <div className="banner banner--info">
          No locations defined yet. Import <code>seed/seed.json</code> in the Firebase
          console (Realtime Database → ⋮ → Import JSON) to bootstrap 64 pallet positions.
        </div>
      )}

      <div className="map">
        {grid.map(([aisle, sides]) => (
          <div className="map__aisle-block" key={aisle}>
            <div className="map__aisle-header">
              <span>AISLE {aisle}</span>
              <span className="hint">{aisleHint(aisle)}</span>
            </div>
            <SideRow side="A" cells={sides.A || []} />
            <div className="map__walkway">↑  FORKLIFT AISLE  ↓</div>
            <SideRow side="B" cells={sides.B || []} />
          </div>
        ))}
      </div>

      <div className="map__legend" style={{ marginTop: 8 }}>
        <span><span className="map__legend-swatch map__legend-swatch--ok"></span>OK (at/above min)</span>
        <span><span className="map__legend-swatch map__legend-swatch--low"></span>LOW (below min)</span>
        <span><span className="map__legend-swatch map__legend-swatch--out"></span>OUT / empty</span>
        <span><span className="map__legend-swatch map__legend-swatch--unassigned"></span>No item assigned</span>
      </div>
    </div>
  )
}

function SideRow({ side, cells }) {
  return (
    <div className="map__side">
      <div className="map__side-label">{side}</div>
      <div className="map__cells">
        {cells.map((c) => <MapCell key={c.binId} {...c} />)}
      </div>
    </div>
  )
}

function MapCell({ binId, pos, side, invRow, item, status }) {
  const mode = item?.tracking_mode || invRow?.tracking_mode || COUNT_MODE
  const qtyLabel = invRow == null
    ? '—'
    : mode === COUNT_MODE
      ? `${Number(invRow.qty ?? 0)}${item?.unit ? ' ' + item.unit : ''}`
      : (invRow.status || '').toUpperCase()
  const label = `${stripLeadingZero(pos)}${side}`

  return (
    <Link
      to={`/bin?id=${encodeURIComponent(binId)}`}
      className={`map__cell map__cell--${status}`}
      title={`${binId}${item ? ' · ' + item.name : ''}`}
    >
      <span className="pos">{label}</span>
      <span className="qty">{qtyLabel}</span>
    </Link>
  )
}

function stripLeadingZero(s) {
  const m = /^0+(\d.*)$/.exec(String(s))
  return m ? m[1] : String(s)
}

function aisleHint(aisle) {
  switch (String(aisle)) {
    case '01': case '02': case '03': return 'drums'
    case '04': return 'pallet goods'
    default: return ''
  }
}
