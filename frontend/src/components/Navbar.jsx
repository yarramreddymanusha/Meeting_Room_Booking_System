import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  const getNavLinkClass = ({ isActive }) =>
    isActive ? 'navbar-link is-active' : 'navbar-link';

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <div className="navbar-left">
          <Link to="/" className="navbar-brand" onClick={closeMenu}>
            <span className="navbar-brand-mark" aria-hidden="true">
              <span className="navbar-brand-dot" />
            </span>
            <span>Mirafra Rooms</span>
          </Link>

          <button
            type="button"
            className="navbar-toggle"
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
            aria-label="Toggle navigation menu"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="M3 5h14M3 10h14M3 15h14"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <nav
          id="primary-navigation"
          aria-label="Primary"
          className={menuOpen ? 'navbar-links is-open' : 'navbar-links'}
        >
          <NavLink to="/" end className={getNavLinkClass} onClick={closeMenu}>
            Dashboard
          </NavLink>
          <NavLink to="/rooms" className={getNavLinkClass} onClick={closeMenu}>
            Rooms
          </NavLink>
          <NavLink to="/bookings" className={getNavLinkClass} onClick={closeMenu}>
            Bookings
          </NavLink>
        </nav>

        <div className={menuOpen ? 'navbar-actions is-open' : 'navbar-actions'}>
          <Link to="/bookings/new" className="btn btn-primary" onClick={closeMenu}>
            Book a room
          </Link>
        </div>
      </div>
    </header>
  );
}
