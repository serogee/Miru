import { containerPresentation, buttonPresentation } from './presentation';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { useHomeParallax } from '../../hooks/useHomeParallax';
import { createHttpServices } from '../../integrations/connectors/http';
import { readDemoHeaderAccount, useOptionalAuth } from '../../lib/auth';
import { homeAssets } from './assets';

type LatestCheckin = {
    entryDate: string;
    name: string;
};

function formatHeroDate(entryDate: string): string {
    const parsed = new Date(`${entryDate}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return entryDate;
    const sameYear = parsed.getUTCFullYear() === new Date().getUTCFullYear();
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        ...(sameYear ? {} : { year: 'numeric' }),
        timeZone: 'UTC',
    }).format(parsed);
}

const grassLayers = [
    {
        image: homeAssets.grass1,
        speed: 0.78,
        endSpeed: 0.86,
        color: '#1A3F39',
        zoom: 1,
        flip: -1,
        reveal: 0.22,
        lift: 24,
        willChange: 'transform',
    },
    {
        image: homeAssets.grass2,
        speed: 0.83,
        endSpeed: 0.89,
        color: '#1B403B',
        zoom: 1.05,
        flip: 1,
        reveal: 0.2,
        lift: 24,
        willChange: 'transform',
    },
    {
        image: homeAssets.grass3,
        speed: 0.87,
        endSpeed: 0.92,
        color: '#1A3F3C',
        zoom: 1.1,
        flip: -1,
        reveal: 0.18,
        lift: 24,
        willChange: 'transform',
    },
    {
        image: homeAssets.grass4,
        speed: 0.91,
        endSpeed: 0.95,
        color: '#153B3A',
        zoom: 1.15,
        flip: 1,
        reveal: 0.16,
        lift: 24,
        willChange: 'auto',
    },
    {
        image: homeAssets.grass5,
        speed: 0.95,
        endSpeed: 0.975,
        color: '#0F3536',
        zoom: 1.2,
        flip: -1,
        reveal: 0.14,
        lift: 24,
        willChange: 'auto',
    },
    {
        image: homeAssets.grass6,
        speed: 1,
        endSpeed: undefined,
        color: '#092F33',
        zoom: 1.25,
        flip: 1,
        reveal: 0.12,
        lift: 0,
        willChange: 'auto',
    },
] as const;

export function Hero() {
    const heroRef = useRef<HTMLElement>(null);
    useHomeParallax(heroRef);
    const auth = useOptionalAuth();
    const [demoSignedIn, setDemoSignedIn] = useState(() =>
        Boolean(readDemoHeaderAccount()),
    );
    const signedIn = Boolean(auth?.user || demoSignedIn);
    const [latest, setLatest] = useState<LatestCheckin | null>(null);

    useEffect(() => {
        const syncDemo = () =>
            setDemoSignedIn(Boolean(readDemoHeaderAccount()));
        window.addEventListener('miru-demo-account-change', syncDemo);
        return () =>
            window.removeEventListener('miru-demo-account-change', syncDemo);
    }, []);

    useEffect(() => {
        if (!signedIn) {
            setLatest(null);
            return;
        }
        const controller = new AbortController();
        createHttpServices()
            .listHistory({ limit: 1 }, controller.signal)
            .then((page) => {
                if (controller.signal.aborted) return;
                const first = page.items[0];
                if (!first) {
                    setLatest(null);
                    return;
                }
                setLatest({
                    entryDate: first.entryDate,
                    name: first.result.name,
                });
            })
            .catch(() => {
                if (!controller.signal.aborted) setLatest(null);
            });
        return () => controller.abort();
    }, [signedIn, auth?.user?.id]);

    const showWelcomeBack = Boolean(signedIn && latest);

    return (
        <section
            className={styles.hero}
            ref={heroRef}
            aria-labelledby="hero-title"
            data-figma-layer="Hero: Forest campsite"
        >
            <div className={styles.heroCopy} data-figma-layer="Hero copy">
                <p className={styles.eyebrow} aria-hidden="true">
                    <span className="tiny-spark [color:rgb(232,_201,_128)] text-[16px] mr-[2px] compact:leading-[1]">
                        ✦
                    </span>
                </p>
                <h1 className={styles.heading} id="hero-title">
                    How are you
                    <br />
                    doing <em>lately?</em>
                </h1>
                <p className={styles.heroDescription}>
                    {showWelcomeBack && latest ? (
                        <span className={styles.heroDescriptionText}>
                            Welcome back. Your last check-in was{' '}
                            {formatHeroDate(latest.entryDate)}, when you met{' '}
                            {latest.name}.
                            <br />
                            Take a breath and see who shows up today.
                        </span>
                    ) : (
                        <span className={styles.heroDescriptionText}>
                            Take a breath. Reflect on your past 7 days.
                            <br />
                            It only takes 5 minutes to find a Mimu that feels
                            just like you.
                        </span>
                    )}
                </p>
                <div className={styles.heroActions}>
                    {showWelcomeBack ? (
                        <Link className={styles.quietLink} to="/dashboard">
                            Open my clearing
                        </Link>
                    ) : (
                        <a className={styles.quietLink} href="#how-it-works">
                            Look around
                        </a>
                    )}
                    <Link className={styles.checkinButton} to="/checkin-test">
                        {showWelcomeBack
                            ? 'Check in today'
                            : 'Start my check-in'}{' '}
                        <svg className="w-[20px] h-[20px] [stroke-width:1.8]">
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
                                    {showWelcomeBack
                                        ? 'Oh, hi again!'
                                        : 'Hi, I’m Mimu.'}
                                    <br />
                                    {showWelcomeBack
                                        ? 'I saved you a spot by the fire.'
                                        : 'Let’s take a little breather.'}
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
                            {
                                '--grass-color': layer.color,
                                '--grass-zoom': layer.zoom,
                                '--grass-flip': layer.flip,
                                '--grass-reveal-ratio': layer.reveal,
                                '--grass-lift': layer.lift + 'px',
                                '--grass-z': index + 5,
                                '--grass-will-change': layer.willChange,
                            } as CSSProperties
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

const styles = {
    hero: [
        'hero theme-art scene-initializing relative isolate overflow-hidden [isolation:isolate]',
        '[background-color:rgb(9,_47,_51)] [background-image:initial]',
    ].join(' '),
    heroCopy: [
        containerPresentation,
        'hero-copy pointer-events-none relative text-center z-[5] pt-[112px] phone:pt-[116px]',
        'tablet:pt-[118px]',
        'short-laptop:pt-[92px]',
    ].join(' '),
    eyebrow: [
        'eyebrow flex items-center text-[10px] font-semibold tracking-[0.18em] leading-[1.7] text-mint justify-center',
        'gap-[10px] compact:tracking-[0.14em] compact:leading-[1]',
    ].join(' '),
    heading: [
        'text-[clamp(64px,_6.3vw,_92px)] mt-[18px] mb-[21px] leading-[1.02] tracking-[-0.058em]',
        '[text-shadow:rgb(6,_39,_42)_0px_2px_30px] mx-auto',
        'phone:text-[clamp(46px,_14.8vw,_58px)]',
        'tablet:text-[60px] desktop-seam:text-[82px]',
        'short-laptop:text-[clamp(54px,_4.7vw,_68px)]',
        'short-laptop:mt-[12px]',
        'short-laptop:mb-[16px]',
        'tall-laptop:text-[82px] compact:mt-[12px]',
        'compact:mb-[16px]',
    ].join(' '),
    heroDescription: [
        'hero-description relative isolate text-[15px] leading-[1.8] text-cream font-medium',
        '[text-shadow:0_2px_8px_rgba(0,0,0,0.8)]',
        'below-desktop:text-[length:var(--text-sm)]',
        'short-laptop:text-[14px]',
        'short-laptop:leading-[1.7]',
        'tall-laptop:text-[length:var(--text-sm)]',
        'compact:leading-[1.7]',
    ].join(' '),
    heroDescriptionText:
        'box-decoration-clone rounded-[3px] bg-forest/70 px-[2px] py-[2px] shadow-[0_0_8px_4px_rgba(9,47,51,0.6)]',
    heroActions: [
        'hero-actions flex items-center justify-center mt-[28px] gap-[28px] narrow:gap-[8px]',
        'roomy-phone:gap-[17px] tablet:gap-[22px]',
        'compact:mt-[22px] short-laptop:mt-[20px]',
    ].join(' '),
    quietLink: [
        'quiet-link text-[14px] text-cream pointer-events-auto inline-flex items-center justify-center min-h-[53px]',
        '[background-image:initial] bg-forest/95 font-semibold leading-[1.4]',
        '[text-decoration-line:none] [text-decoration-thickness:initial] [text-decoration-style:initial]',
        '[text-decoration-color:initial] [white-space-collapse:collapse] [text-wrap-mode:nowrap]',
        '[transition-duration:0.2s,_0.2s] [transition-timing-function:ease,_ease] [transition-delay:0s,_0s]',
        '[transition-property:background,_border-color] px-[20px] py-[12px] border-[1px] border-solid',
        'border-cream/70 rounded-[7px] gap-[12px]',
        'narrow:text-[length:var(--text-xs)] narrow:px-[12px]',
        'narrow:gap-[6px] roomy-compact:text-[12px]',
        'roomy-compact:px-[16px] roomy-compact:gap-[8px]',
        'compact:min-h-[48px] [&:hover:not(:active)]:bg-forest-light',
        'active:[background-color:rgb(27,_71,_64)]',
    ].join(' '),
    checkinButton: [
        buttonPresentation,
        'button-primary checkin-trigger min-h-[53px] text-forest text-[14px] font-[650] bg-mint',
        '[background-image:none] [box-shadow:rgb(95,_132,_90)_0px_4px_0px] pointer-events-auto px-[25px] py-[13px]',
        '[border-color:transparent] rounded-[7px] gap-[27px] compact:min-h-[48px]',
        'narrow:text-[length:var(--text-xs)] narrow:[white-space-collapse:collapse]',
        'narrow:[text-wrap-mode:nowrap] narrow:px-[12px]',
        'narrow:gap-[12px] roomy-compact:text-[12px]',
        'roomy-compact:px-[20px] roomy-compact:gap-[20px]',
        '[&:hover]:[background-color:rgb(217,_242,_188)] [&:hover]:[background-image:initial]',
    ].join(' '),
    speechBubble: [
        'speech-bubble [background-image:initial] [background-color:rgb(246,_241,_219)] [color:rgb(37,_74,_68)]',
        'text-[length:var(--text-xs)] font-medium leading-[1.7] [box-shadow:rgba(9,_47,_51,_0.467)_3px_4px_0px]',
        '[white-space-collapse:collapse] [text-wrap-mode:wrap] text-center px-[15px] py-[12px] border-[3px]',
        'border-solid [border-color:rgb(33,_73,_67)] rounded-[8px] compact:px-[11px]',
        'compact:py-[10px] after:[content:""] after:[background-image:initial]',
        'after:[background-color:rgb(246,_241,_219)] after:[border-right-width:3px]',
        'after:[border-right-style:solid] after:[border-right-color:rgb(33,_73,_67)]',
        'after:[border-bottom-width:3px] after:[border-bottom-style:solid]',
        'after:[border-bottom-color:rgb(33,_73,_67)]',
    ].join(' '),
    scrollCue: [
        'scroll-cue absolute flex items-center bottom-[20px] left-[50%] [transform:translateX(-50%)] z-[12]',
        'text-[12px] [color:rgb(196,_210,_184)] [white-space-collapse:collapse] [text-wrap-mode:nowrap] font-medium',
        'leading-[1.4] min-h-[44px] gap-[10px] compact:bottom-[21px]',
        'compact:text-[length:var(--text-xs)] compact:gap-[8px]',
    ].join(' '),
    scrollCueIcon: [
        'scroll-cue-icon shrink-0 w-[18px] h-[18px] [fill:none] [stroke:var(--mint)] [stroke-width:1.5]',
        '[stroke-linecap:round] [stroke-linejoin:round] compact:w-[16px]',
        'compact:h-[16px]',
    ].join(' '),
} as const;
