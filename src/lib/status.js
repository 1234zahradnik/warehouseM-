// Computes inventory status from item + qty/status. Mirrors the rules in the
// project plan so the BinPage, MapView, and AlertsPage all agree.

export const COUNT_MODE = 'count'
export const VISUAL_MODE = 'visual'

// Returns one of: 'ok' | 'low' | 'out' | 'unassigned'
export function deriveStatus({ item, inv }) {
  if (!inv || !inv.item_id) return 'unassigned'
  const mode = inv.tracking_mode || item?.tracking_mode || COUNT_MODE

  if (mode === VISUAL_MODE) {
    // Visual mode stores the literal status: 'full' | 'partial' | 'empty'.
    switch (inv.status) {
      case 'full':    return 'ok'
      case 'partial': return 'low'
      case 'empty':   return 'out'
      default:        return 'unassigned'
    }
  }

  // Count mode
  const qty = Number(inv.qty ?? 0)
  const min = Number(item?.min_qty ?? 0)
  if (qty <= 0) return 'out'
  if (min > 0 && qty < min) return 'low'
  return 'ok'
}

export function statusLabel(status) {
  switch (status) {
    case 'ok':         return 'OK'
    case 'low':        return 'LOW'
    case 'out':        return 'OUT'
    case 'unassigned': return 'UNASSIGNED'
    default:           return String(status || '').toUpperCase()
  }
}
