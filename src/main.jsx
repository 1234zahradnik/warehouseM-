import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import './styles.css'

// Recover the original path/query from the 404.html SPA fallback (see public/404.html).
// If GitHub Pages served us through 404.html, the URL looks like
// /warehouse/?p=%2Fbin&q=id%3DA-01-03-B — re-stitch it before React Router boots.
;(function rehydrateSpaPath() {
  const params = new URLSearchParams(window.location.search)
  const p = params.get('p')
  if (p == null) return
  const q = params.get('q')
  const target = p + (q ? '?' + q : '') + window.location.hash
  window.history.replaceState(null, '', import.meta.env.BASE_URL.replace(/\/$/, '') + target)
})()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)
