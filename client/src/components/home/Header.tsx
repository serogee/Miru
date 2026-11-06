import { useState } from 'react'
import { Link } from 'react-router'
import { homeAssets } from './assets'
import { Icon } from './Icons'

const links = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#meet-mimu', label: 'Meet Mimu' },
  { href: '#about', label: 'Our little story' },
]

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header className="site-header" data-figma-layer="Navigation">
      <div className="nav-wrap home-container flex items-center justify-between">
        <a className="wordmark" href="#" aria-label="Miru home">
          <img
            className="logo-slime"
            src={homeAssets.logo}
            width="36"
            height="32"
            alt=""
            aria-hidden="true"
          />
          <span>
            miru<span className="wordmark-dot">.</span>
          </span>
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map(({ href, label }) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
        </nav>
        <div className="nav-actions flex items-center">
          <Link className="text-button login-trigger" to="/login">
            Log in
          </Link>
          <Link
            className="button button-small checkin-trigger"
            to="/checkin-test"
          >
            <span className="checkin-label-desktop">Start my check-in</span>
            <span className="checkin-label-mobile">Check-in</span>{' '}
            <Icon name="arrow" />
          </Link>
          <button
            className="menu-toggle"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <span />
            <span />
          </button>
        </div>
      </div>
      <nav
        id="mobile-menu"
        className="mobile-menu"
        aria-label="Mobile navigation"
        hidden={!menuOpen}
      >
        {links.map(({ href, label }) => (
          <a key={href} href={href} onClick={() => setMenuOpen(false)}>
            {label}
          </a>
        ))}
      </nav>
    </header>
  )
}
