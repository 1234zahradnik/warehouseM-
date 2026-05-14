import { NavLink, Link } from 'react-router-dom'

export default function Header() {
  return (
    <header className="header">
      <Link to="/" className="header__brand">WAREHOUSE // INV</Link>
      <nav className="header__nav">
        <NavLink to="/" end>Map</NavLink>
        <NavLink to="/scan">Scan</NavLink>
        <NavLink to="/items">Items</NavLink>
        <NavLink to="/alerts">Alerts</NavLink>
        <NavLink to="/admin">Admin</NavLink>
      </nav>
    </header>
  )
}
