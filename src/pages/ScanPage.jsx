import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'

// ScanPage — opens the rear-facing camera, decodes a QR code, and routes to
// /bin?id=<binId>. The QR codes printed on bins encode full URLs
// (https://.../warehouse/?bin=A-01-03-B) — we accept either a full URL or
// a bare bin ID like "A-01-03-B".
//
// Fallback: manual typing for when a label is missing/damaged.

const READER_ID = 'scan-reader'
// Bin IDs look like ZONE-AISLE-RACK-BIN. Zone can be alphanumeric (A or "ELEC").
const BIN_RE = /([A-Z0-9]+-\d{1,3}-\d{1,3}-[A-Z0-9]+)/i

export default function ScanPage() {
  const navigate = useNavigate()
  const scannerRef = useRef(null)
  const startedRef = useRef(false)
  const [status, setStatus] = useState('idle') // idle | starting | scanning | error | stopped
  const [error, setError] = useState('')
  const [manual, setManual] = useState('')

  useEffect(() => {
    // Capture the React-controlled <div id="scan-reader"> in a local var so the
    // cleanup function can check it even if the ref re-mounts.
    let cancelled = false
    const el = document.getElementById(READER_ID)
    if (!el) return

    const scanner = new Html5Qrcode(READER_ID, {
      verbose: false,
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
    })
    scannerRef.current = scanner

    setStatus('starting')
    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 260, height: 260 }, aspectRatio: 1 },
        (decoded) => {
          if (cancelled) return
          const binId = extractBinId(decoded)
          if (!binId) return // ignore non-warehouse QRs
          // Stop the camera before navigating so the stream is fully released.
          scanner.stop().catch(() => {}).finally(() => {
            navigate(`/bin?id=${encodeURIComponent(binId)}`)
          })
        },
        // onScanFailure: ignored — fires once per frame when no QR is in view.
        () => {},
      )
      .then(() => { if (!cancelled) { startedRef.current = true; setStatus('scanning') } })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message || String(err))
        setStatus('error')
      })

    return () => {
      cancelled = true
      if (startedRef.current && scannerRef.current) {
        scannerRef.current.stop().catch(() => {}).finally(() => {
          scannerRef.current?.clear?.()
          scannerRef.current = null
        })
      }
    }
  }, [navigate])

  function submitManual(e) {
    e.preventDefault()
    const binId = extractBinId(manual)
    if (!binId) {
      setError('That doesn\'t look like a bin ID. Expected format: ZONE-AISLE-RACK-BIN (e.g. A-01-03-B).')
      return
    }
    navigate(`/bin?id=${encodeURIComponent(binId)}`)
  }

  return (
    <div className="stack">
      <div className="page-title">
        <h1>SCAN</h1>
        <span className="sub">Point camera at bin QR</span>
      </div>

      <div className="scan-frame">
        <div id={READER_ID} style={{ width: '100%', height: '100%' }} />
      </div>

      {status === 'starting' && <div className="muted">Starting camera…</div>}
      {status === 'error' && (
        <div className="banner banner--err">
          Camera unavailable: {error}
          <div className="muted" style={{ marginTop: 6, fontSize: 12 }}>
            On phones, this page must be served over HTTPS and you need to grant
            camera permission. You can still type a bin ID below.
          </div>
        </div>
      )}

      <form className="stack" onSubmit={submitManual}>
        <div className="label-row"><span>Or type a bin ID</span><span className="muted">manual entry</span></div>
        <div className="row">
          <input
            className="input"
            placeholder="A-01-03-B"
            value={manual}
            onChange={(e) => setManual(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
          />
          <button className="btn btn--primary" type="submit">GO</button>
        </div>
      </form>
    </div>
  )
}

// Accepts a full URL (`...?bin=A-01-03-B`) or just `A-01-03-B`. Returns the
// canonical bin ID or null if nothing matches.
export function extractBinId(raw) {
  if (!raw) return null
  const s = String(raw).trim()

  // Try parsing as a URL first to pull out ?bin=…
  try {
    const u = new URL(s)
    const bin = u.searchParams.get('bin')
    if (bin) {
      const m = BIN_RE.exec(bin)
      if (m) return m[1].toUpperCase()
    }
  } catch { /* not a URL — fall through */ }

  const m = BIN_RE.exec(s)
  return m ? m[1].toUpperCase() : null
}
