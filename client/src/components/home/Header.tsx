import { containerPresentation, buttonPresentation } from './presentation';
import { useState } from 'react';
import { Link } from 'react-router';
import { homeAssets } from './assets';
import { Icon } from './Icons';

const links = [
    { href: '#how-it-works', label: 'How it works' },
    { href: '#meet-mimu', label: 'Meet Mimu' },
    { href: '#about', label: 'Our little story' },
];

export function Header() {
    const [menuOpen, setMenuOpen] = useState(false);

    return (
        <header className={styles.siteHeader} data-figma-layer="Navigation">
            <div className={styles.navWrap}>
                <a className={styles.wordmark} href="#" aria-label="Miru home">
                    <img
                        className={styles.logoSlime}
                        src={homeAssets.logo}
                        width="36"
                        height="32"
                        alt=""
                        aria-hidden="true"
                    />
                    <span>
                        miru<span className={styles.wordmarkDot}>.</span>
                    </span>
                </a>
                <nav className={styles.desktopNav} aria-label="Main navigation">
                    {links.map(({ href, label }) => (
                        <a
                            className={styles.desktopLink}
                            key={href}
                            href={href}
                        >
                            {label}
                        </a>
                    ))}
                </nav>
                <div className={styles.navActions}>
                    <Link className={styles.textButton} to="/login">
                        Log in
                    </Link>
                    <Link className={styles.checkinButton} to="/checkin-test">
                        <span className={styles.checkinLabelDesktop}>
                            Start my check-in
                        </span>
                        <span className={styles.checkinLabelMobile}>
                            Check-in
                        </span>{' '}
                        <Icon className={styles.checkinIcon} name="arrow" />
                    </Link>
                    <button
                        className={styles.menuToggle}
                        type="button"
                        aria-expanded={menuOpen}
                        aria-controls="mobile-menu"
                        aria-label={
                            menuOpen ? 'Close navigation' : 'Open navigation'
                        }
                        onClick={() => setMenuOpen(!menuOpen)}
                    >
                        <span className={styles.menuLine} />
                        <span className={styles.menuLineSecond} />
                    </button>
                </div>
            </div>
            <nav
                id="mobile-menu"
                className={styles.mobileMenu}
                aria-label="Mobile navigation"
                hidden={!menuOpen}
            >
                {links.map(({ href, label }) => (
                    <a
                        className={styles.mobileLink}
                        key={href}
                        href={href}
                        onClick={() => setMenuOpen(false)}
                    >
                        {label}
                    </a>
                ))}
            </nav>
        </header>
    );
}

// Exact presentation values; scene coordinates remain in parallax.css.
const styles = {
    siteHeader:
        'site-header absolute h-[90px] top-[0px] left-[0px] right-[0px] z-[20] [@media(width<=760px)]:h-[77px]',
    navWrap: [
        containerPresentation,
        'nav-wrap flex items-center justify-between h-[100%] [border-bottom-width:1px] [border-bottom-style:solid]',
        '[border-bottom-color:var(--line)]',
    ].join(' '),
    wordmark: [
        'wordmark inline-flex items-center text-[34px] leading-[1] font-[750] tracking-[-2px] gap-[9px]',
        '[@media(width<=350px)]:gap-[6px] [@media(width<=760px)]:text-[31px]',
    ].join(' '),
    logoSlime: [
        'logo-slime [stroke:none] w-[36px] h-[32px] [image-rendering:pixelated] shrink-0 [object-fit:contain]',
        '[@media(width<=760px)]:w-[30px] [@media(width<=760px)]:h-[28px]',
    ].join(' '),
    wordmarkDot: 'wordmark-dot text-mint',
    desktopNav: [
        'desktop-nav flex text-[12px] ml-[110px] [color:rgb(213,_224,_212)] gap-[35px]',
        '[@media(width<=760px)]:hidden [@media(width<=1100px)]:ml-[10px] [@media(width<=1100px)]:gap-[24px]',
    ].join(' '),
    desktopLink: [
        '[transition-duration:0.2s] [transition-timing-function:ease] [transition-delay:0s]',
        '[transition-property:color] [&:hover]:text-mint',
    ].join(' '),
    navActions: [
        'nav-actions flex items-center gap-[26px] [@media(width<=480px)]:gap-[8px]',
        '[@media(width>480px)_and_(width<=760px)]:gap-[12px] [@media(width>760px)_and_(width<=1100px)]:gap-[18px]',
    ].join(' '),
    textButton: [
        'text-button login-trigger [background-image:none] [background-color:initial] text-[13px] min-h-[44px]',
        'inline-flex items-center justify-center leading-[1.4] px-[3px] py-[8px] border-[0px]',
        '[@media(width<=760px)]:hidden',
    ].join(' '),
    checkinButton: [
        buttonPresentation,
        'button-small checkin-trigger min-h-[40px] text-forest text-[12px] font-[650] bg-mint',
        '[background-image:none] px-[15px] py-[11px] [border-color:transparent] rounded-[5px] gap-[15px]',
        '[@media(width<=760px)]:min-h-[44px] [@media(width<=760px)]:text-[length:var(--text-xs)]',
        '[@media(width<=350px)]:[white-space-collapse:collapse] [@media(width<=350px)]:[text-wrap-mode:nowrap]',
        '[@media(width<=350px)]:py-[9px] [@media(width>350px)_and_(width<=760px)]:py-[10px]',
        '[@media(width<=480px)]:px-[8px] [@media(width<=480px)]:gap-[6px]',
        '[@media(width>480px)_and_(width<=760px)]:px-[12px] [@media(width>480px)_and_(width<=760px)]:gap-[10px]',
        '[&:hover]:[background-color:rgb(217,_242,_188)] [&:hover]:[background-image:initial]',
    ].join(' '),
    checkinLabelDesktop: 'checkin-label-desktop [@media(width<=760px)]:hidden',
    checkinLabelMobile:
        'checkin-label-mobile hidden [@media(width<=760px)]:inline',
    checkinIcon:
        'w-[16px] h-[16px] [stroke-width:1.8] [@media(width<=760px)]:w-[14px] [@media(width<=760px)]:h-[14px]',
    menuToggle: [
        'menu-toggle hidden [background-image:none] [background-color:initial] w-[42px] h-[42px] p-[10px]',
        'border-[1px] border-solid border-line [@media(width<=760px)]:block [@media(width<=760px)]:w-[44px]',
        '[@media(width<=760px)]:h-[44px] [@media(width<=760px)]:p-[8px]',
    ].join(' '),
    menuLine: 'block h-[2px] bg-mint [background-image:none] mx-[0px] my-[5px]',
    menuLineSecond:
        'block h-[2px] bg-mint [background-image:none] mx-[0px] my-[5px]',
    mobileMenu: [
        'mobile-menu bg-forest [background-image:none] [border-bottom-width:1px] [border-bottom-style:solid]',
        '[border-bottom-color:var(--line)] px-[28px] py-[16px] [&[hidden]]:hidden',
    ].join(' '),
    mobileLink: 'block text-[14px] px-[0px] py-[12px]',
} as const;
