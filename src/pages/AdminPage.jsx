import { useMemo, useState } from 'react'
import { ref, set, remove, update } from 'firebase/database'
import { db } from '../firebaseConfig.js'
import { useDbValue } from '../lib/useDbValue.js'
import { COUNT_MODE, VISUAL_MODE } from '../lib/status.js'

// AdminPage — two tabs: items (catalog) and locations (pallet positions).
// Both are live-driven from Firebase, so changes show up on the map and bin
// pages without a refresh.

const TABS = [
  { id: 'items', label: 'ITEMS' },
  { id: 'locations', label: 'LOCATIONS' },
]

export default function AdminPage() {
  const [tab, setTab] = useState('items')
  return (
    <div className="stack">
      <div className="page-title">
        <h1>ADMIN</h1>
        <span className="sub">catalog &amp; layout</span>
      </div>

      <div className="btn-row" style={{ flexWrap: 'wrap' }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`btn ${tab === t.id ? 'btn--primary' : ''}`}
            onClick={() => setTab(t.id)}
            style={{ flex: '0 0 auto', minHeight: 44, padding: '0 18px', fontSize: 13 }}
          >{t.label}</button>
        ))}
      </div>

      {tab === 'items' && <ItemsAdmin />}
      {tab === 'locations' && <LocationsAdmin />}
    </div>
  )
}

// ------------------------------------------------------------------
// ITEMS
// ------------------------------------------------------------------

function ItemsAdmin() {
  const items = useDbValue('items')
  const inv = useDbValue('inventory')
  const [editingId, setEditingId] = useState(null) // item id or '__new__'

  const itemsList = useMemo(
    () => Object.entries(items.value || {}).sort((a, b) => (a[1].name || '').localeCompare(b[1].name || '')),
    [items.value],
  )

  // Count usage per item so we can warn before delete.
  const useCount = useMemo(() => {
    const map = new Map()
    for (const row of Object.values(inv.value || {})) {
      if (!row?.item_id) continue
      map.set(row.item_id, (map.get(row.item_id) || 0) + 1)
    }
    return map
  }, [inv.value])

  return (
    <div className="stack">
      {editingId === '__new__' ? (
        <ItemEditor
          id={null}
          item={blankItem()}
          existing={items.value || {}}
          onDone={() => setEditingId(null)}
        />
      ) : (
        <button className="btn btn--primary" onClick={() => setEditingId('__new__')}>+ ADD ITEM</button>
      )}

      {items.loading && <div className="muted">Loading items…</div>}
      {!items.loading && itemsList.length === 0 && (
        <div className="banner banner--info">No items yet. Click ADD ITEM to start your catalog.</div>
      )}

      {itemsList.map(([id, item]) => (
        <div className="card" key={id}>
          {editingId === id ? (
            <ItemEditor
              id={id}
              item={item}
              existing={items.value || {}}
              onDone={() => setEditingId(null)}
            />
          ) : (
            <ItemRow
              id={id}
              item={item}
              uses={useCount.get(id) || 0}
              onEdit={() => setEditingId(id)}
            />
          )}
        </div>
      ))}
    </div>
  )
}

function ItemRow({ id, item, uses, onEdit }) {
  async function handleDelete() {
    const msg = uses > 0
      ? `"${item.name}" is assigned to ${uses} location${uses === 1 ? '' : 's'}. Deleting the item won't clear those assignments — they'll just show "item not found". Continue?`
      : `Delete "${item.name}"?`
    if (!window.confirm(msg)) return
    try {
      await remove(ref(db, `items/${id}`))
    } catch (e) {
      window.alert('Delete failed: ' + e.message)
    }
  }

  return (
    <div>
      <div className="row row--between" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <div className="card__value">{item.name || '(unnamed)'}</div>
          <div className="dim" style={{ fontSize: 12, marginTop: 4 }}>
            id: <span className="mono-id">{id}</span> · {item.part_number || '—'} · {item.category || 'uncategorized'}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            unit: {item.unit || 'each'} · min {item.min_qty ?? '—'} / max {item.max_qty ?? '—'} ·
            mode: {item.tracking_mode || COUNT_MODE} · used in {uses} location{uses === 1 ? '' : 's'}
          </div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn" style={{ minHeight: 40, padding: '0 14px', fontSize: 12 }} onClick={onEdit}>EDIT</button>
          <button className="btn btn--out" style={{ minHeight: 40, padding: '0 14px', fontSize: 12 }} onClick={handleDelete}>DEL</button>
        </div>
      </div>
    </div>
  )
}

function blankItem() {
  return {
    name: '',
    part_number: '',
    category: '',
    unit: 'each',
    min_qty: 0,
    max_qty: 0,
    vendor: '',
    notes: '',
    tracking_mode: COUNT_MODE,
  }
}

function ItemEditor({ id, item, existing, onDone }) {
  const isNew = id == null
  const [draft, setDraft] = useState({ ...blankItem(), ...item })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  function patch(k, v) { setDraft((d) => ({ ...d, [k]: v })) }

  async function save() {
    setErr('')
    if (!draft.name.trim()) { setErr('Name is required.'); return }
    let targetId = id
    if (isNew) {
      targetId = slugify(draft.name)
      if (!targetId) { setErr('Cannot derive an ID from that name. Try a more alphanumeric name.'); return }
      if (existing[targetId]) { setErr(`Item id "${targetId}" already exists. Edit it instead, or rename your new item.`); return }
    }
    const payload = {
      name: draft.name.trim(),
      part_number: draft.part_number.trim(),
      category: draft.category.trim(),
      unit: draft.unit.trim() || 'each',
      min_qty: Number(draft.min_qty) || 0,
      max_qty: Number(draft.max_qty) || 0,
      vendor: draft.vendor.trim(),
      notes: draft.notes.trim(),
      tracking_mode: draft.tracking_mode === VISUAL_MODE ? VISUAL_MODE : COUNT_MODE,
    }
    setBusy(true)
    try {
      await set(ref(db, `items/${targetId}`), payload)
      onDone()
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <div className="row row--between">
        <strong>{isNew ? 'NEW ITEM' : `EDIT: ${id}`}</strong>
        <button className="btn btn--ghost" onClick={onDone} style={{ minHeight: 36, padding: '0 12px', fontSize: 12 }}>CANCEL</button>
      </div>

      <Field label="Name *">
        <input className="input" value={draft.name} onChange={(e) => patch('name', e.target.value)} placeholder="Drum, Yellow, 55 gal" />
      </Field>
      {isNew && draft.name && (
        <div className="muted" style={{ fontSize: 11 }}>id will be: <span className="mono-id">{slugify(draft.name) || '(invalid)'}</span></div>
      )}

      <div className="row" style={{ gap: 10 }}>
        <Field label="Part #" style={{ flex: 1 }}>
          <input className="input" value={draft.part_number} onChange={(e) => patch('part_number', e.target.value)} placeholder="DRM-YEL-55" />
        </Field>
        <Field label="Category" style={{ flex: 1 }}>
          <input className="input" value={draft.category} onChange={(e) => patch('category', e.target.value)} placeholder="Drums" />
        </Field>
      </div>

      <div className="row" style={{ gap: 10 }}>
        <Field label="Unit" style={{ flex: 1 }}>
          <input className="input" value={draft.unit} onChange={(e) => patch('unit', e.target.value)} placeholder="drum, each, roll…" />
        </Field>
        <Field label="Vendor" style={{ flex: 1 }}>
          <input className="input" value={draft.vendor} onChange={(e) => patch('vendor', e.target.value)} />
        </Field>
      </div>

      <div className="row" style={{ gap: 10 }}>
        <Field label="Min qty" style={{ flex: 1 }}>
          <input className="input" inputMode="numeric" pattern="[0-9]*" value={draft.min_qty} onChange={(e) => patch('min_qty', e.target.value.replace(/[^0-9]/g, ''))} />
        </Field>
        <Field label="Max qty" style={{ flex: 1 }}>
          <input className="input" inputMode="numeric" pattern="[0-9]*" value={draft.max_qty} onChange={(e) => patch('max_qty', e.target.value.replace(/[^0-9]/g, ''))} />
        </Field>
      </div>

      <Field label="Tracking mode">
        <div className="btn-row">
          <button
            type="button"
            className={`btn ${draft.tracking_mode === COUNT_MODE ? 'btn--primary' : ''}`}
            onClick={() => patch('tracking_mode', COUNT_MODE)}
            style={{ flex: 1, minHeight: 44 }}
          >COUNT (qty)</button>
          <button
            type="button"
            className={`btn ${draft.tracking_mode === VISUAL_MODE ? 'btn--primary' : ''}`}
            onClick={() => patch('tracking_mode', VISUAL_MODE)}
            style={{ flex: 1, minHeight: 44 }}
          >VISUAL (full/partial/empty)</button>
        </div>
      </Field>

      <Field label="Notes">
        <textarea className="textarea" value={draft.notes} onChange={(e) => patch('notes', e.target.value)} />
      </Field>

      {err && <div className="banner banner--err">{err}</div>}
      <button className="btn btn--primary" onClick={save} disabled={busy}>
        {busy ? 'Saving…' : (isNew ? 'CREATE ITEM' : 'SAVE')}
      </button>
    </div>
  )
}

// ------------------------------------------------------------------
// LOCATIONS
// ------------------------------------------------------------------

function LocationsAdmin() {
  const locations = useDbValue('locations')
  const items = useDbValue('items')
  const inv = useDbValue('inventory')
  const [adding, setAdding] = useState(false)

  // Group by aisle for display.
  const byAisle = useMemo(() => {
    const map = new Map()
    for (const [id, loc] of Object.entries(locations.value || {})) {
      const a = loc?.aisle || '??'
      if (!map.has(a)) map.set(a, [])
      map.get(a).push([id, loc])
    }
    for (const list of map.values()) {
      list.sort((x, y) => x[0].localeCompare(y[0]))
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      const an = Number(a), bn = Number(b)
      if (Number.isFinite(an) && Number.isFinite(bn)) return an - bn
      return a.localeCompare(b)
    })
  }, [locations.value])

  const itemOptions = useMemo(
    () => Object.entries(items.value || {})
      .map(([id, it]) => ({ id, label: `${it.name}${it.part_number ? ' · ' + it.part_number : ''}` }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    [items.value],
  )

  return (
    <div className="stack">
      {adding ? (
        <LocationEditor existing={locations.value || {}} onDone={() => setAdding(false)} />
      ) : (
        <button className="btn btn--primary" onClick={() => setAdding(true)}>+ ADD LOCATION</button>
      )}

      {locations.loading && <div className="muted">Loading locations…</div>}

      {byAisle.map(([aisle, list]) => (
        <div key={aisle} className="card">
          <div className="card__label">Aisle {aisle}</div>
          <div className="stack" style={{ marginTop: 8 }}>
            {list.map(([id, loc]) => (
              <LocationRow
                key={id}
                id={id}
                loc={loc}
                inv={(inv.value || {})[id]}
                itemOptions={itemOptions}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function LocationRow({ id, loc, inv, itemOptions }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const currentItem = inv?.item_id || ''

  async function setItem(itemId) {
    setBusy(true); setErr('')
    try {
      if (itemId === '') {
        // Clear assignment but keep any qty/last_updated history.
        await update(ref(db, `inventory/${id}`), { item_id: null })
      } else {
        await update(ref(db, `inventory/${id}`), { item_id: itemId })
      }
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete location ${id}? Any inventory record at this position will also be removed.`)) return
    try {
      await remove(ref(db, `locations/${id}`))
      await remove(ref(db, `inventory/${id}`))
    } catch (e) { window.alert('Delete failed: ' + e.message) }
  }

  return (
    <div className="row row--between" style={{ alignItems: 'flex-start', gap: 8, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="mono-id" style={{ fontSize: 13 }}>{id}</div>
        <div className="dim" style={{ fontSize: 12 }}>{loc.label}</div>
        {inv && inv.item_id && (
          <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
            qty {Number(inv.qty ?? 0)} · last by {inv.last_updated_by || '—'}
          </div>
        )}
        {err && <div className="banner banner--err" style={{ marginTop: 6 }}>{err}</div>}
      </div>
      <div className="stack" style={{ width: 220 }}>
        <select
          className="input"
          value={currentItem}
          disabled={busy}
          onChange={(e) => setItem(e.target.value)}
          style={{ minHeight: 36, padding: '0 8px', fontSize: 12 }}
        >
          <option value="">— no item —</option>
          {itemOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <button
          className="btn btn--out"
          onClick={handleDelete}
          style={{ minHeight: 36, padding: '0 12px', fontSize: 12 }}
        >DEL</button>
      </div>
    </div>
  )
}

function LocationEditor({ existing, onDone }) {
  const [draft, setDraft] = useState({ zone: 'A', aisle: '', rack: '', bin: 'A', label: '', type: 'pallet' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  function patch(k, v) { setDraft((d) => ({ ...d, [k]: v })) }
  const id = `${(draft.zone||'').toUpperCase()}-${pad2(draft.aisle)}-${pad2(draft.rack)}-${(draft.bin||'').toUpperCase()}`
  const autoLabel = `Aisle ${pad2(draft.aisle)} / Pos ${stripLead(draft.rack)}${(draft.bin||'').toUpperCase()}`

  async function save() {
    setErr('')
    if (!draft.zone || !draft.aisle || !draft.rack || !draft.bin) {
      setErr('Zone, aisle, position, and side are all required.')
      return
    }
    if (existing[id]) { setErr(`Location ${id} already exists.`); return }
    setBusy(true)
    try {
      await set(ref(db, `locations/${id}`), {
        zone: draft.zone.toUpperCase(),
        aisle: pad2(draft.aisle),
        rack: pad2(draft.rack),
        bin: draft.bin.toUpperCase(),
        label: (draft.label || autoLabel).trim(),
        type: draft.type || 'pallet',
      })
      onDone()
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  return (
    <div className="card stack">
      <div className="row row--between">
        <strong>NEW LOCATION</strong>
        <button className="btn btn--ghost" onClick={onDone} style={{ minHeight: 36, padding: '0 12px', fontSize: 12 }}>CANCEL</button>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <Field label="Zone" style={{ flex: 1 }}>
          <input className="input" value={draft.zone} onChange={(e) => patch('zone', e.target.value)} />
        </Field>
        <Field label="Aisle" style={{ flex: 1 }}>
          <input className="input" inputMode="numeric" pattern="[0-9]*" value={draft.aisle} onChange={(e) => patch('aisle', e.target.value.replace(/[^0-9]/g, ''))} placeholder="01" />
        </Field>
        <Field label="Position" style={{ flex: 1 }}>
          <input className="input" inputMode="numeric" pattern="[0-9]*" value={draft.rack} onChange={(e) => patch('rack', e.target.value.replace(/[^0-9]/g, ''))} placeholder="01-08" />
        </Field>
        <Field label="Side" style={{ flex: 1 }}>
          <input className="input" value={draft.bin} onChange={(e) => patch('bin', e.target.value)} placeholder="A or B" />
        </Field>
      </div>
      <Field label={`Label (auto: "${autoLabel}")`}>
        <input className="input" value={draft.label} onChange={(e) => patch('label', e.target.value)} placeholder="leave blank to use auto" />
      </Field>
      <div className="muted" style={{ fontSize: 12 }}>ID will be: <span className="mono-id">{id}</span></div>
      {err && <div className="banner banner--err">{err}</div>}
      <button className="btn btn--primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'CREATE LOCATION'}</button>
    </div>
  )
}

// ------------------------------------------------------------------
// helpers
// ------------------------------------------------------------------

function Field({ label, children, style }) {
  return (
    <div style={style}>
      <div className="label-row"><span>{label}</span></div>
      {children}
    </div>
  )
}

function pad2(s) {
  const t = String(s || '').trim()
  if (!t) return ''
  return t.length === 1 ? '0' + t : t
}

function stripLead(s) {
  const m = /^0+(\d.*)$/.exec(String(s || ''))
  return m ? m[1] : String(s || '')
}

// Slugify an item name → snake_case ID. Strips anything non-alphanumeric to
// underscores, collapses runs, trims edges, caps length.
function slugify(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
}
