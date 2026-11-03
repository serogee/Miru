import { Link } from 'react-router'
import { homeAssets } from './assets'
import { Icon } from './Icons'

export function ClosingInvitation() {
  return (
    <section
      className="closing-section"
      aria-labelledby="closing-title"
      data-figma-layer="Closing invitation"
    >
      <div className="home-container closing-content">
        <div className="closing-mimu" aria-hidden="true">
          <span className="orbit-spark">✦</span>
          <img
            src={homeAssets.mimuHead}
            alt=""
            loading="lazy"
            width="1536"
            height="1024"
          />
          <span className="mini-pond" />
          <span className="orbit-spark second-spark">✧</span>
        </div>
        <div className="closing-copy">
          <h2 id="closing-title">
            Just start with <em>how you are.</em>
          </h2>
          <p>
            You don’t have to have it all figured out. Mimu will be right here.
          </p>
        </div>
        <Link
          className="button button-primary checkin-trigger"
          to="/checkin-test"
        >
          Start my check-in <Icon name="arrow" />
        </Link>
      </div>
    </section>
  )
}
