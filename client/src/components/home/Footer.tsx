import { Link } from 'react-router'

export function Footer() {
  return (
    <footer
      className="site-footer"
      id="about"
      data-figma-layer="Footer and project information"
    >
      <div className="home-container">
        <div className="footer-main">
          <div className="footer-story">
            <a className="wordmark" href="#" aria-label="Miru home">
              <span>
                miru<span className="wordmark-dot">.</span>
              </span>
            </a>
            <p>A little reflection of your week.</p>
          </div>
          <nav className="footer-links" aria-label="Footer navigation">
            <a href="#how-it-works">How it works</a>
            <a href="#meet-mimu">Meet Mimu</a>
            <Link to="/about">About the project</Link>
            <Link to="/privacy">Privacy</Link>
            <Link to="/contact">Contact</Link>
            <Link className="login-trigger" to="/login">
              Log in
            </Link>
          </nav>
        </div>
        <div className="footer-disclaimer">
          <svg aria-hidden="true">
            <use href="#heart" />
          </svg>
          <p>
            Miru is a reflection tool, not a medical service. It can’t diagnose
            or treat any condition. If you’re struggling or worried about your
            health, please talk to a trusted adult, school counselor, or health
            professional.
          </p>
        </div>
        <div className="footer-bottom">
          <span>© 2026 Miru. A little reflection of your week.</span>
          <span>
            Made with care{' '}
            <span className="footer-heart" aria-hidden="true">
              ♡
            </span>
          </span>
          <a href="#">Back to the clearing</a>
        </div>
      </div>
    </footer>
  )
}
