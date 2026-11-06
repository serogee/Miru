import { homeAssets } from './assets'
import { Icon } from './Icons'

const steps = [
  {
    art: 'answer',
    title: 'A few honest answers.',
    description:
      'Check in about your sleep, mood, stress, movement, and everyday habits. Just you, as you are.',
  },
  {
    art: 'transform',
    title: 'A little shapeshifting.',
    description:
      'Mimu takes a humanlike slime form, with an expression and a posture that reflect your week.',
  },
  {
    art: 'reflection',
    title: 'A moment for yourself.',
    description:
      'Understand what your slime is reflecting, with gentle words and a few small ideas to take with you.',
  },
] as const

function Illustration({
  figure = false,
  little = false,
}: {
  figure?: boolean
  little?: boolean
}) {
  return (
    <div
      className={
        figure
          ? 'instruction-figure'
          : `instruction-mimu${little ? ' little-blob' : ''}`
      }
    >
      <img
        src={homeAssets.mimuFamily}
        alt=""
        loading="lazy"
        width="1254"
        height="1254"
      />
    </div>
  )
}

function StepArt({ kind }: { kind: (typeof steps)[number]['art'] }) {
  return (
    <div className={`step-art ${kind}-art`} aria-hidden="true">
      {kind === 'answer' && (
        <>
          <Illustration />
          <span className="pixel-chat chat-large">
            <span />
            <span />
            <span />
          </span>
        </>
      )}
      {kind === 'transform' && (
        <div className="transform-pair">
          <Illustration little />
          <Icon name="arrow" className="transform-arrow" />
          <Illustration figure />
        </div>
      )}
      {kind === 'reflection' && (
        <>
          <span className="reflection-water" />
          <Illustration figure />
        </>
      )}
    </div>
  )
}

export function HowItWorks() {
  return (
    <section
      className="how-section section-pad"
      id="how-it-works"
      aria-labelledby="how-title"
      data-figma-layer="How it works"
    >
      <div className="home-container">
        <div className="section-heading centered text-center">
          <p className="eyebrow" aria-hidden="true">
            <Icon name="leaf" />
          </p>
          <h2 id="how-title">
            Reflect on <em>your week.</em>
          </h2>
          <p>
            Some weeks are a lot. Some are a little lighter.{' '}
            <span className="reflection-subtitle-line">
              Mimu is a reflection of your week, never a definition of you.
            </span>
          </p>
        </div>
        <div className="steps grid">
          {steps.map(({ art, title, description }, index) => (
            <article className="step" key={art}>
              <StepArt kind={art} />
              <span className="step-number" aria-label={`Step ${index + 1}`}>
                {index + 1}
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
