import { Routes, Route, Navigate, useSearchParams } from 'react-router-dom'
import Header from './components/Header.jsx'
import Home from './pages/Home.jsx'
import BinPage from './pages/BinPage.jsx'
import ScanPage from './pages/ScanPage.jsx'
import ItemsPage from './pages/ItemsPage.jsx'
import AlertsPage from './pages/AlertsPage.jsx'
import AdminPage from './pages/AdminPage.jsx'

// QR codes encode URLs like `.../warehouse/?bin=A-01-03-B`.
// Catch that at the root and redirect to /bin?id=... so the bin page can render.
function RootOrBin() {
  const [params] = useSearchParams()
  const bin = params.get('bin')
  if (bin) return <Navigate to={`/bin?id=${encodeURIComponent(bin)}`} replace />
  return <Home />
}

export default function App() {
  return (
    <div className="app">
      <Header />
      <main className="main">
        <Routes>
          <Route path="/" element={<RootOrBin />} />
          <Route path="/bin" element={<BinPage />} />
          <Route path="/scan" element={<ScanPage />} />
          <Route path="/items" element={<ItemsPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}
