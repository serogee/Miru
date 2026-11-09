import { containerPresentation, buttonPresentation } from './presentation';
import { useRef, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { useHomeParallax } from '../../hooks/useHomeParallax';
import { homeAssets } from './assets';

const grassLayers = [
    { image: homeAssets.grass1, speed: 0.78, endSpeed: 0.86, color: '#1A3F39' },
    { image: homeAssets.grass2, speed: 0.83, endSpeed: 0.89, color: '#1B403B' },
    { image: homeAssets.grass3, speed: 0.87, endSpeed: 0.92, color: '#1A3F3C' },
    { image: homeAssets.grass4, speed: 0.91, endSpeed: 0.95, color: '#153B3A' },
    {
        image: homeAssets.grass5,
        speed: 0.95,
        endSpeed: 0.975,
        color: '#0F3536',
    },
    {
        image: homeAssets.grass6,
        speed: 1,
        endSpeed: undefined,
        color: '#092F33',
    },
] as const;

export function Hero() {
    const heroRef = useRef<HTMLElement>(null);
    useHomeParallax(heroRef);
    return (
        <section
            className={styles.hero}
            ref={heroRef}
            aria-labelledby="hero-title"
            data-figma-layer="Hero: Forest campsite"
        >
            <div className={styles.heroCopy} data-figma-layer="Hero copy">
                <p className={styles.eyebrow} aria-hidden="true">
                    <span className={styles.tinySpark}>✦</span>
                </p>
                <h1 className={styles.heading} id="hero-title">
                    How are you
                    <br />
                    doing <em>lately?</em>
                </h1>
                <p className={styles.heroDescription}>
                    Take a breath. Reflect on your week.
                    <br />
                    It only takes 5 minutes to find a Mimu that feels just like
                    you.
                </p>
                <div className={styles.heroActions}>
                    <a className={styles.quietLink} href="#how-it-works">
                        Look around
                    </a>
                    <Link className={styles.checkinButton} to="/checkin-test">
                        Start my check-in{' '}
                        <svg className={styles.checkinIcon}>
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
                        data-speed="0.5"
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
                            <span
                                className="fire-source-anchor"
                                aria-hidden="true"
                            ></span>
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
                            <span
                                className="fire-water-anchor"
                                aria-hidden="true"
                            ></span>
                            <div
                                className="mimu-position"
                                data-figma-layer="02: Seated Mimu and aligned speech bubble"
                            >
                                <div className={styles.speechBubble}>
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
                        style={
                            { '--grass-color': layer.color } as CSSProperties
                        }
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

            <a className={styles.scrollCue} href="#how-it-works">
                <span>Make yourself at home</span>
                <svg
                    className={styles.scrollCueIcon}
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path d="M12 4v15m-6-6 6 6 6-6" />
                </svg>
            </a>
        </section>
    );
}

// Exact presentation values; scene coordinates remain in parallax.css.
const styles = {
    hero: [
        'hero scene-initializing relative isolate overflow-hidden [isolation:isolate]',
        '[background-color:rgb(9,_47,_51)] [background-image:initial]',
    ].join(' '),
    heroCopy: [
        containerPresentation,
        'hero-copy pointer-events-none relative text-center z-[5] pt-[112px] [@media(width<=480px)]:pt-[116px]',
        '[@media(width>480px)_and_(width<=760px)]:pt-[118px]',
        '[@media(width>=761px)_and_(width<1100px)_and_(height<=820px)]:pt-[92px]',
    ].join(' '),
    eyebrow: [
        'eyebrow flex items-center text-[10px] font-[600] tracking-[0.18em] leading-[1.7] text-mint justify-center',
        'gap-[10px] [@media(width<=760px)]:tracking-[0.14em] [@media(width<=760px)]:leading-[1]',
    ].join(' '),
    tinySpark:
        'tiny-spark [color:rgb(232,_201,_128)] text-[16px] mr-[2px] [@media(width<=760px)]:leading-[1]',
    heading: [
        'text-[clamp(64px,_6.3vw,_92px)] mt-[18px] mb-[21px] leading-[1.02] tracking-[-0.058em]',
        '[text-shadow:rgb(6,_39,_42)_0px_2px_30px] mx-[auto]',
        '[@media(width<=480px)]:text-[clamp(46px,_14.8vw,_58px)]',
        '[@media(width>480px)_and_(width<=760px)]:text-[60px] [@media(width>760px)_and_(width<761px)]:text-[82px]',
        '[@media(width>=761px)_and_(width<1100px)_and_(height<=820px)]:text-[clamp(54px,_4.7vw,_68px)]',
        '[@media(width>=761px)_and_(width<1100px)_and_(height<=820px)]:mt-[12px]',
        '[@media(width>=761px)_and_(width<1100px)_and_(height<=820px)]:mb-[16px]',
        '[@media(width>=761px)_and_(width<1100px)_and_(height>820px)]:text-[82px] [@media(width<=760px)]:mt-[12px]',
        '[@media(width<=760px)]:mb-[16px]',
    ].join(' '),
    heroDescription: [
        'hero-description text-[15px] leading-[1.8] [color:rgb(199,_213,_202)] font-[400]',
        '[@media(width<761px)]:text-[length:var(--text-sm)]',
        '[@media(width>=761px)_and_(width<1100px)_and_(height<=820px)]:text-[14px]',
        '[@media(width>=761px)_and_(width<1100px)_and_(height<=820px)]:leading-[1.7]',
        '[@media(width>=761px)_and_(width<1100px)_and_(height>820px)]:text-[length:var(--text-sm)]',
        '[@media(width<=760px)]:leading-[1.7]',
    ].join(' '),
    heroActions: [
        'hero-actions flex items-center justify-center mt-[28px] gap-[28px] [@media(width<=350px)]:gap-[8px]',
        '[@media(width>350px)_and_(width<=480px)]:gap-[17px] [@media(width>480px)_and_(width<=760px)]:gap-[22px]',
        '[@media(width<=760px)]:mt-[22px] [@media(width>=761px)_and_(width<1100px)_and_(height<=820px)]:mt-[20px]',
    ].join(' '),
    quietLink: [
        'quiet-link text-[14px] text-cream pointer-events-auto inline-flex items-center justify-center min-h-[53px]',
        '[background-image:initial] [background-color:transparent] font-[500] leading-[1.4]',
        '[text-decoration-line:none] [text-decoration-thickness:initial] [text-decoration-style:initial]',
        '[text-decoration-color:initial] [white-space-collapse:collapse] [text-wrap-mode:nowrap]',
        '[transition-duration:0.2s,_0.2s] [transition-timing-function:ease,_ease] [transition-delay:0s,_0s]',
        '[transition-property:background,_border-color] px-[20px] py-[12px] border-[1px] border-solid',
        '[border-color:rgb(138,_167,_149)] rounded-[7px] gap-[12px]',
        '[@media(width<=350px)]:text-[length:var(--text-xs)] [@media(width<=350px)]:px-[12px]',
        '[@media(width<=350px)]:gap-[6px] [@media(width>350px)_and_(width<=760px)]:text-[12px]',
        '[@media(width>350px)_and_(width<=760px)]:px-[16px] [@media(width>350px)_and_(width<=760px)]:gap-[8px]',
        '[@media(width<=760px)]:min-h-[48px] [&:hover:not(:active)]:[background-color:rgba(198,_230,_168,_0.07)]',
        'active:[background-color:rgba(198,_230,_168,_0.125)]',
    ].join(' '),
    checkinButton: [
        buttonPresentation,
        'button-primary checkin-trigger min-h-[53px] text-forest text-[14px] font-[650] bg-mint',
        '[background-image:none] [box-shadow:rgb(95,_132,_90)_0px_4px_0px] pointer-events-auto px-[25px] py-[13px]',
        '[border-color:transparent] rounded-[7px] gap-[27px] [@media(width<=760px)]:min-h-[48px]',
        '[@media(width<=350px)]:text-[length:var(--text-xs)] [@media(width<=350px)]:[white-space-collapse:collapse]',
        '[@media(width<=350px)]:[text-wrap-mode:nowrap] [@media(width<=350px)]:px-[12px]',
        '[@media(width<=350px)]:gap-[12px] [@media(width>350px)_and_(width<=760px)]:text-[12px]',
        '[@media(width>350px)_and_(width<=760px)]:px-[20px] [@media(width>350px)_and_(width<=760px)]:gap-[20px]',
        '[&:hover]:[background-color:rgb(217,_242,_188)] [&:hover]:[background-image:initial]',
    ].join(' '),
    checkinIcon: 'w-[20px] h-[20px] [stroke-width:1.8]',
    speechBubble: [
        'speech-bubble [background-image:initial] [background-color:rgb(246,_241,_219)] [color:rgb(37,_74,_68)]',
        'text-[length:var(--text-xs)] font-[500] leading-[1.7] [box-shadow:rgba(9,_47,_51,_0.467)_3px_4px_0px]',
        '[white-space-collapse:collapse] [text-wrap-mode:wrap] text-center px-[15px] py-[12px] border-[3px]',
        'border-solid [border-color:rgb(33,_73,_67)] rounded-[8px] [@media(width<=760px)]:px-[11px]',
        '[@media(width<=760px)]:py-[10px] after:[content:""] after:[background-image:initial]',
        'after:[background-color:rgb(246,_241,_219)] after:[border-right-width:3px]',
        'after:[border-right-style:solid] after:[border-right-color:rgb(33,_73,_67)]',
        'after:[border-bottom-width:3px] after:[border-bottom-style:solid]',
        'after:[border-bottom-color:rgb(33,_73,_67)]',
    ].join(' '),
    scrollCue: [
        'scroll-cue absolute flex items-center bottom-[20px] left-[50%] [transform:translateX(-50%)] z-[12]',
        'text-[12px] [color:rgb(196,_210,_184)] [white-space-collapse:collapse] [text-wrap-mode:nowrap] font-[500]',
        'leading-[1.4] min-h-[44px] gap-[10px] [@media(width<=760px)]:bottom-[21px]',
        '[@media(width<=760px)]:text-[length:var(--text-xs)] [@media(width<=760px)]:gap-[8px]',
    ].join(' '),
    scrollCueIcon: [
        'scroll-cue-icon shrink-0 w-[18px] h-[18px] [fill:none] [stroke:var(--mint)] [stroke-width:1.5]',
        '[stroke-linecap:round] [stroke-linejoin:round] [@media(width<=760px)]:w-[16px]',
        '[@media(width<=760px)]:h-[16px]',
    ].join(' '),
} as const;
