import { Link } from 'react-router'
import { homeAssets } from './assets'
import { Icon, type IconName } from './Icons'

interface FeaturedForm {
  name: string
  code: string
  kind: string
  icon: IconName
  image: string
  alt: string
  description: string
}

const forms: FeaturedForm[] = [
  {
    name: 'Sunny Mimu',
    code: 'RPCE',
    kind: 'sunny',
    icon: 'sun',
    image: homeAssets.sunnyMimu,
    alt: 'Alert blue Mimu smiling with an upright, open stance',
    description:
      'Well-rested and ready to wander. A little sunshine, with room to breathe.',
  },
  {
    name: 'Sleepy Mimu',
    code: 'SPCD',
    kind: 'sleepy',
    icon: 'moon',
    image: homeAssets.sleepyMimu,
    alt: 'Sleepy blue Mimu nodding off, with a drooping head, closed eyelids and a tiny yawning mouth',
    description:
      'Heavy eyelids and a light heart. Happily drifting into the slow lane.',
  },
  {
    name: 'Stormy Mimu',
    code: 'SLTD',
    kind: 'stormy',
    icon: 'cloud',
    image: homeAssets.stormyMimu,
    alt: 'Exhausted blue Mimu with heavy eyes, slumped shoulders and a hand against its temple',
    description:
      'A crowded mind and a battery blinking low. It’s been a heavy week on sleepy shoulders.',
  },
  {
    name: 'Ember Mimu',
    code: 'RLTE',
    kind: 'ember',
    icon: 'bolt',
    image: homeAssets.emberMimu,
    alt: 'Awake blue Mimu standing upright with steady open eyes, a small frown, gently raised shoulders and both feet planted',
    description:
      'Rested and carrying a few clouds. There’s still a spark in you, even when the week feels heavy.',
  },
]

export function FeaturedMimu() {
  return (
    <section
      className="gallery-section section-pad"
      id="meet-mimu"
      aria-labelledby="gallery-title"
      data-figma-layer="Meet the slime forms"
    >
      <div className="home-container">
        <div className="gallery-heading">
          <div>
            <p className="eyebrow" aria-hidden="true">
              <span>✦</span>
            </p>
            <h2 id="gallery-title">
              <span>Which Mimu</span>{' '}
              <span>
                are you <em>today?</em>
              </span>
            </h2>
          </div>
          <p className="gallery-intro">
            A little sunny, a little sleepy, or a bit of everything, your Mimu
            can change with every check-in. There are 16 forms to meet. Here are
            four of them.
          </p>
        </div>
        <div className="slime-gallery grid">
          {forms.map((form) => (
            <article
              className={`slime-card ${form.kind}-card`}
              key={form.code}
              tabIndex={0}
              aria-label={`${form.name}, ${form.code}: ${form.description}`}
            >
              <div className="slime-card-top">
                <span className="mimu-code">{form.code}</span>
                <Icon name={form.icon} />
              </div>
              <div className="sprite-stage">
                <img
                  className="featured-mimu"
                  src={form.image}
                  alt={form.alt}
                  loading="lazy"
                  width="1024"
                  height="1536"
                />
                <span className="sprite-ground" aria-hidden="true" />
              </div>
              <div className="slime-card-copy">
                <h3>{form.name}</h3>
                <p>{form.description}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="all-forms-link">
          <Link className="button button-forms" to="/mimu">
            Explore all 16 Mimu forms
          </Link>
        </div>
        <div className="gallery-bottom">
          <p>
            16 forms. Plenty of room for a mixed week.
            <br />
            <span>There’s no best slime to be.</span>
          </p>
        </div>
      </div>
    </section>
  )
}
