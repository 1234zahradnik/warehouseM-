import { useEffect, useState } from 'react'
import { ref, onValue } from 'firebase/database'
import { db } from '../firebaseConfig.js'

// Live subscription to a Realtime DB path. Returns { value, loading, error }.
// `value` is the raw snapshot value — usually an object keyed by ID, or null
// if the path doesn't exist yet.
export function useDbValue(path) {
  const [value, setValue] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!path) { setLoading(false); return }
    setLoading(true)
    const off = onValue(
      ref(db, path),
      (snap) => { setValue(snap.val()); setLoading(false) },
      (err) => { setError(err.message); setLoading(false) },
    )
    return off
  }, [path])

  return { value, loading, error }
}
