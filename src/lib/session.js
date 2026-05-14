// Lightweight "who am I" until Firebase Auth is wired up. The user types their
// name once and it gets stamped on transactions so the audit log isn't anonymous.

const KEY = 'wh.user'

export function getUser() {
  try { return localStorage.getItem(KEY) || '' } catch { return '' }
}

export function setUser(name) {
  try { localStorage.setItem(KEY, name) } catch {}
}

export function ensureUser() {
  let u = getUser()
  if (!u) {
    u = (window.prompt('Your name (stamped on inventory updates):') || '').trim()
    if (u) setUser(u)
  }
  return u || 'unknown'
}
