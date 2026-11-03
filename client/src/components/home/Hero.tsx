import { useRef, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { useHomeParallax } from '../../hooks/useHomeParallax'
import { homeAssets } from './assets'

const grassLayers = [
  { image: homeAssets.grass1, speed: 0.78, endSpeed: 0.86, color: '#1A3F39' },
  { image: homeAssets.grass2, speed: 0.83, endSpeed: 0.89, color: '#1B403B' },
  { image: homeAssets.grass3, speed: 0.87, endSpeed: 0.92, color: '#1A3F3C' },
  { image: homeAssets.grass4, speed: 0.91, endSpeed: 0.95, color: '#153B3A' },
  { image: homeAssets.grass5, speed: 0.95, endSpeed: 0.975, color: '#0F3536' },
  { image: homeAssets.grass6, speed: 1, endSpeed: undefined, color: '#092F33' },
] as const

export function Hero() {
  const heroRef = useRef<HTMLElement>(null)
  useHomeParallax(heroRef)
  return (
    <section
      className="hero scene-initializing relative isolate overflow-hidden"
      ref={heroRef}
      aria-labelledby="hero-title"
      data-figma-layer="Hero: Forest campsite"
    >
      <div className="hero-copy home-container" data-figma-layer="Hero copy">
        <p className="eyebrow" aria-hidden="true">
          <span className="tiny-spark">✦</span>
        </p>
        <h1 id="hero-title">
          How are you
          <br />
          doing <em>lately?</em>
        </h1>
        <p className="hero-description">
          Take a breath. Reflect on your week.
          <br />
          It only takes 5 minutes to find a Mimu that feels just like you.
        </p>
        <div className="hero-actions">
          <a className="quiet-link" href="#how-it-works">
            Look around
          </a>
          <Link
            className="button button-primary checkin-trigger"
            to="/checkin-test"
          >
            Start my check-in{' '}
            <svg>
              <use href="#arrow" />
            </svg>
          </Link>
        </div>
      </div>

      <div
        className="hero-world absolute inset-0 overflow-hidden"
        role="img"
        aria-label="A quiet pixel-art forest campsite with a large tent, campfire and first-aid bag. Seated blue Mimu rests beside a small puddle, with its reflection confined to the water. Six overlapping grass layers meet the page background."
      >
        <div
          className="camp-scene"
          data-figma-layer="Scene: shared artwork coordinates"
        >
          <div
            className="depth-motion far-depth"
            data-depth="far"
            data-speed="0.22"
          >
            <img
              className="forest-slice"
              src={homeAssets.farForest}
              alt=""
              width="1671"
              height="941"
            />
          </div>
          <div
            className="depth-motion middle-depth"
            data-depth="middle"
            data-speed="0.43"
          >
            <img
              className="forest-slice"
              src={homeAssets.middleForest}
              alt=""
              width="1671"
              height="941"
            />
          </div>
          <div
            className="depth-motion near-depth"
            data-depth="near"
            data-speed="0.66"
          >
            <img
              className="forest-slice tree-headroom"
              src={homeAssets.treeHeadroom}
              alt=""
              width="1671"
              height="941"
            />
            <img
              className="forest-slice"
              src={homeAssets.nearForest}
              alt=""
              width="1671"
              height="941"
            />
          </div>
          <div
            className="depth-motion camp-depth"
            data-depth="camp"
            data-speed="0.5"
          >
            <div className="tent-plate">
              <img
                className="clearing-base"
                src={homeAssets.clearing}
                alt=""
                fetchPriority="high"
                width="2112"
                height="745"
              />
              <span className="fire-source-anchor" aria-hidden="true"></span>
            </div>
            <div className="pond-plate">
              <img
                className="pond-insert"
                src={homeAssets.pond}
                alt=""
                width="1987"
                height="791"
              />
              <div
                className="fire-reflection-window"
                data-water-outline="685,510 704,512 720,516 740,520 780,526 817,535 850,547 882,555 907,568 929,580 932,597 928,610 915,625 893,638 866,646 811,652 793,660 755,672 747,680 670,684 648,680 636,674 595,670 587,660 578,652 566,649 528,645 500,643 469,636 464,630 450,622 430,615 412,606 407,600 401,592 391,585 390,575 389,570 389,562 390,556 399,550 434,544 440,539 455,534 467,530 490,525 510,521 545,518 590,516 615,512 650,512"
                aria-hidden="true"
              >
                <img
                  className="fire-reflection"
                  src={homeAssets.fireReflection}
                  alt=""
                  hidden
                  width="1988"
                  height="791"
                />
              </div>
              <span className="fire-water-anchor" aria-hidden="true"></span>
              <div
                className="mimu-position"
                data-figma-layer="02: Seated Mimu and aligned speech bubble"
              >
                <div className="speech-bubble">
                  Hi, I’m Mimu.
                  <br />
                  Let’s take a little breather.
                </div>
                <div className="mimu-crop hero-mimu">
                  <img
                    src={homeAssets.seatedMimu}
                    alt=""
                    width="1304"
                    height="1206"
                  />
                </div>
              </div>
              <div
                className="water-reflection-window"
                data-figma-layer="03: Puddle boundary mask"
              >
                <div
                  className="mimu-crop mimu-reflection"
                  data-figma-layer="04: Proportional water reflection"
                >
                  <img
                    src={homeAssets.seatedMimu}
                    alt=""
                    width="1304"
                    height="1206"
                  />
                </div>
                <span
                  className="pond-ripple ripple-one"
                  aria-hidden="true"
                ></span>
                <span
                  className="pond-ripple ripple-two"
                  aria-hidden="true"
                ></span>
              </div>
            </div>
          </div>
        </div>
        <div
          className="atmosphere-layer"
          data-figma-layer="05: Upper atmosphere"
        ></div>
        {grassLayers.map((layer, index) => (
          <div
            key={layer.image}
            className={`depth-motion grass-motion grass-motion-${index + 1}`}
            data-depth={`grass${index + 1}`}
            data-speed={layer.speed}
            data-end-speed={layer.endSpeed}
            style={{ '--grass-color': layer.color } as CSSProperties}
          >
            <img
              className={`grass-layer grass-band grass-band-${index + 1}`}
              src={layer.image}
              alt=""
              width="2172"
              height="724"
            />
            <span className="grass-extension" aria-hidden="true" />
          </div>
        ))}
      </div>

      <a className="scroll-cue" href="#how-it-works">
        <span>Make yourself at home</span>
        <svg className="scroll-cue-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 4v15m-6-6 6 6 6-6" />
        </svg>
      </a>
    </section>
  )
}
