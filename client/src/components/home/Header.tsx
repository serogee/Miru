import { containerPresentation, buttonPresentation } from './presentation';
import { useState } from 'react';
import { Link } from 'react-router';
import {
    readDemoHeaderAccount,
    saveDemoHeaderAccount,
    useOptionalAuth,
} from '../../lib/auth';
import { clearStoredAiSuggestions } from '../../lib/chat-session';
import { AccountMenu } from '../ui/AccountMenu';
import { homeAssets } from './assets';
import { Icon } from './Icons';

const links = [
    { href: '#how-it-works', label: 'How it works' },
    { href: '#meet-mimu', label: 'Meet Mimu' },
    { href: '#about', label: 'Our little story' },
];

export function Header() {
    const [menuOpen, setMenuOpen] = useState(false);
    const auth = useOptionalAuth();
    const [demoAccount, setDemoAccount] = useState(() =>
        readDemoHeaderAccount(),
    );
    const liveUser = auth?.user ?? null;
    const isDemo = !liveUser && Boolean(demoAccount);
    const signedIn = Boolean(liveUser || demoAccount);

    async function handleSignOut() {
        saveDemoHeaderAccount(null);
        clearStoredAiSuggestions();
        setDemoAccount(null);
        if (liveUser && auth) {
            await auth.signOut();
            return;
        }
        await fetch('/api/v1/auth/logout', {
            method: 'POST',
            credentials: 'same-origin',
        });
    }

    return (
        <header
            className="site-header fixed h-[90px] top-0 left-0 right-0 z-[20] bg-forest compact:h-[77px]"
            data-figma-layer="Navigation"
        >
            <div className={signedIn ? styles.navWrapSignedIn : styles.navWrap}>
                <a
                    className={
                        signedIn ? styles.wordmarkSignedIn : styles.wordmark
                    }
                    href="#"
                    aria-label="Miru home"
                >
                    <img
                        className={
                            signedIn
                                ? styles.logoSlimeSignedIn
                                : styles.logoSlime
                        }
                        src={homeAssets.logo}
                        width="36"
                        height="32"
                        alt=""
                        aria-hidden="true"
                    />
                    <span>
                        miru<span className="wordmark-dot text-mint">.</span>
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
                <div
                    className={
                        signedIn ? styles.navActionsSignedIn : styles.navActions
                    }
                >
                    {!signedIn && (
                        <Link className={styles.textButton} to="/login">
                            Log in
                        </Link>
                    )}
                    <Link
                        className={
                            signedIn
                                ? styles.checkinButtonSignedIn
                                : styles.checkinButton
                        }
                        to="/checkin-test"
                    >
                        <span className="checkin-label-desktop compact:hidden">
                            Start my check-in
                        </span>
                        <span className="checkin-label-mobile hidden compact:inline">
                            Check-in
                        </span>{' '}
                        <Icon
                            className="w-[16px] h-[16px] [stroke-width:1.8] compact:w-[14px] compact:h-[14px]"
                            name="arrow"
                        />
                    </Link>
                    {signedIn && (
                        <AccountMenu
                            signedIn
                            isDemo={isDemo}
                            displayName={
                                liveUser?.fullName || demoAccount?.displayName
                            }
                            email={liveUser?.email}
                            avatarUrl={liveUser?.avatarUrl}
                            loginHref="/login"
                            onSignOut={handleSignOut}
                        />
                    )}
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
                        <span className="block h-[2px] bg-mint [background-image:none] mx-0 my-[5px]" />
                        <span className="block h-[2px] bg-mint [background-image:none] mx-0 my-[5px]" />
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
                        className="block text-[14px] px-0 py-[12px]"
                        key={href}
                        href={href}
                        onClick={() => setMenuOpen(false)}
                    >
                        {label}
                    </a>
                ))}
                {signedIn ? (
                    <Link
                        className="block text-[14px] px-0 py-[12px]"
                        to="/dashboard"
                        onClick={() => setMenuOpen(false)}
                    >
                        Saved check-ins
                    </Link>
                ) : (
                    <Link
                        className="block text-[14px] px-0 py-[12px]"
                        to="/login"
                        onClick={() => setMenuOpen(false)}
                    >
                        Log in
                    </Link>
                )}
            </nav>
        </header>
    );
}

const styles = {
    navWrap: [
        containerPresentation,
        'nav-wrap flex items-center justify-between h-full [border-bottom-width:1px] [border-bottom-style:solid]',
        '[border-bottom-color:var(--line)]',
    ].join(' '),
    navWrapSignedIn: [
        'home-container w-[min(var(--container),_calc(100%_-_112px))] mx-auto',
        'mid-size:w-[calc(100%_-_72px)] tablet:w-[calc(100%_-_44px)] phone:w-[calc(100%_-_24px)]',
        'nav-wrap flex items-center justify-between gap-1.5 h-full [border-bottom-width:1px] [border-bottom-style:solid]',
        '[border-bottom-color:var(--line)]',
    ].join(' '),
    wordmark: [
        'wordmark inline-flex min-h-[44px] items-center text-[34px] leading-[1] font-[750] tracking-[-2px] gap-[9px]',
        'narrow:gap-[6px] compact:text-[31px]',
    ].join(' '),
    wordmarkSignedIn: [
        'wordmark inline-flex min-h-[44px] items-center text-[34px] leading-[1] font-[750] tracking-[-2px] gap-[9px]',
        'tablet:text-[31px] roomy-phone:text-[27px] narrow:text-[24px] narrow:gap-[5px]',
    ].join(' '),
    logoSlime: [
        'logo-slime [stroke:none] w-[36px] h-[32px] [image-rendering:pixelated] shrink-0 object-contain',
        'compact:w-[30px] compact:h-[28px]',
    ].join(' '),
    logoSlimeSignedIn: [
        'logo-slime [stroke:none] w-[36px] h-[32px] [image-rendering:pixelated] shrink-0 object-contain',
        'roomy-compact:w-[30px] roomy-compact:h-[28px] narrow:w-[24px] narrow:h-[22px]',
    ].join(' '),
    desktopNav: [
        'desktop-nav flex text-[12px] ml-[110px] [color:rgb(213,_224,_212)] gap-[35px]',
        'compact:hidden below-wide:ml-[10px] below-wide:gap-[24px]',
    ].join(' '),
    desktopLink: [
        '[transition-duration:0.2s] [transition-timing-function:ease] [transition-delay:0s]',
        '[transition-property:color] [&:hover]:text-mint',
    ].join(' '),
    navActions: [
        'nav-actions flex items-center gap-[26px] phone:gap-[8px]',
        'tablet:gap-[12px] mid-size:gap-[18px]',
    ].join(' '),
    navActionsSignedIn: [
        'nav-actions flex items-center gap-[26px] phone:gap-[6px]',
        'tablet:gap-[12px] mid-size:gap-[18px]',
        '[&_button[data-account-menu-trigger]]:phone:gap-1 [&_button[data-account-menu-trigger]]:phone:pl-1 [&_button[data-account-menu-trigger]]:phone:pr-1.5',
    ].join(' '),
    textButton: [
        'text-button login-trigger [background-image:none] [background-color:initial] text-[13px] min-h-[44px]',
        'inline-flex items-center justify-center leading-[1.4] px-[3px] py-[8px] border-0',
        'compact:hidden',
    ].join(' '),
    checkinButton: [
        buttonPresentation,
        'button-small checkin-trigger min-h-[40px] text-forest text-[12px] font-[650] bg-mint',
        '[background-image:none] px-[15px] py-[11px] [border-color:transparent] rounded-[5px] gap-[15px]',
        'compact:min-h-[44px] compact:text-[length:var(--text-xs)]',
        'compact:[white-space-collapse:collapse] compact:[text-wrap-mode:nowrap]',
        'narrow:py-[9px] roomy-compact:py-[10px]',
        'phone:px-[8px] phone:gap-[6px]',
        'tablet:px-[12px] tablet:gap-[10px]',
        '[&:hover]:[background-color:rgb(217,_242,_188)] [&:hover]:[background-image:initial]',
    ].join(' '),
    checkinButtonSignedIn: [
        buttonPresentation,
        'button-small checkin-trigger min-h-[40px] text-forest text-[12px] font-[650] bg-mint',
        '[background-image:none] px-[15px] py-[11px] [border-color:transparent] rounded-[5px] gap-[15px]',
        'compact:min-h-[44px] compact:text-[length:var(--text-xs)]',
        'compact:[white-space-collapse:collapse] compact:[text-wrap-mode:nowrap]',
        'narrow:py-[9px] roomy-compact:py-[10px]',
        'phone:px-[8px] phone:gap-[4px]',
        'tablet:px-[12px] tablet:gap-[10px]',
        '[&:hover]:[background-color:rgb(217,_242,_188)] [&:hover]:[background-image:initial]',
    ].join(' '),
    menuToggle: [
        'menu-toggle hidden [background-image:none] [background-color:initial] w-[42px] h-[42px] p-[10px]',
        'border-[1px] border-solid border-line compact:block compact:w-[44px]',
        'compact:h-[44px] compact:p-[8px]',
    ].join(' '),
    mobileMenu: [
        'mobile-menu bg-forest [background-image:none] [border-bottom-width:1px] [border-bottom-style:solid]',
        '[border-bottom-color:var(--line)] px-[28px] py-[16px] [&[hidden]]:hidden',
    ].join(' '),
} as const;
