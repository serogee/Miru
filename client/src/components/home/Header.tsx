import { containerPresentation, buttonPresentation } from './presentation';
import { useState } from 'react';
import { Link } from 'react-router';
import {
    readDemoHeaderAccount,
    saveDemoHeaderAccount,
    useOptionalAuth,
} from '../../lib/auth';
import { clearStoredAiSuggestions } from '../../lib/chat-session';
import { resetDewBalance } from '../../lib/dew';
import { AccountMenu, AccountMenuContent } from '../ui/AccountMenu';
import { StandaloneDewPill } from '../ui/DewPill';
import { AppTabs, MobileTabLinks, SiteHeader } from '../ui/SiteHeader';
import { ThemeChoiceRow, ThemeToggle } from '../ui/ThemeControls';
import { homeAssets } from './assets';
import { Icon } from './Icons';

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
        resetDewBalance();
        setDemoAccount(null);
        window.dispatchEvent(new Event('miru-demo-account-change'));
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
        <SiteHeader
            className="site-header fixed left-0 right-0 top-0 z-30 bg-forest"
            barClassName={styles.navWrap}
            actionsClassName={styles.navActions}
            figmaLayer="Navigation"
            brand={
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
                        miru<span className="wordmark-dot text-mint">.</span>
                    </span>
                </a>
            }
            tabs={
                <AppTabs
                    signedIn={signedIn}
                    isHome
                    className="ml-[60px] below-wide:ml-[10px]"
                />
            }
            themeButton={<ThemeToggle className="hidden expanded:flex" />}
            dewPill={
                signedIn ? (
                    <StandaloneDewPill
                        className="hidden expanded:flex"
                        signedIn
                    />
                ) : undefined
            }
            actions={
                !signedIn ? (
                    <Link className={styles.textButton} to="/login">
                        Log in
                    </Link>
                ) : undefined
            }
            accountMenu={
                signedIn ? (
                    <AccountMenu
                        showCheckin={false}
                        signedIn
                        isDemo={isDemo}
                        displayName={
                            liveUser?.fullName || demoAccount?.displayName
                        }
                        email={liveUser?.email}
                        avatarUrl={liveUser?.avatarUrl}
                        loginHref="/login"
                        onSignOut={handleSignOut}
                        className="compact:hidden"
                    />
                ) : undefined
            }
            mobileToggle={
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
                    <span className="mx-0 my-[5px] block h-[2px] bg-mint [background-image:none]" />
                    <span className="mx-0 my-[5px] block h-[2px] bg-mint [background-image:none]" />
                </button>
            }
            checkinButton={
                <Link
                    className={styles.checkinButton}
                    to="/checkin-test"
                    data-header-checkin
                >
                    <span className="checkin-label-desktop compact:hidden">
                        {signedIn ? 'New check-in' : 'Start my check-in'}
                    </span>
                    <span className="checkin-label-mobile hidden compact:inline">
                        Check-in
                    </span>{' '}
                    <Icon
                        className="h-[16px] w-[16px] [stroke-width:1.8] compact:h-[14px] compact:w-[14px]"
                        name="arrow"
                    />
                </Link>
            }
            mobileDrawer={
                <nav
                    id="mobile-menu"
                    className={styles.mobileMenu}
                    aria-label="Mobile navigation"
                    hidden={!menuOpen}
                >
                    <MobileTabLinks
                        signedIn={signedIn}
                        isHome
                        onSelect={() => setMenuOpen(false)}
                    />
                    {!signedIn && (
                        <div className="mt-2 border-t border-[var(--line)] pt-3">
                            <p className="pb-2 text-[10px] font-semibold uppercase tracking-wider text-sage">
                                Theme
                            </p>
                            <ThemeChoiceRow tone="dark" />
                        </div>
                    )}
                    {signedIn ? (
                        <div
                            data-mobile-account-menu
                            className="mt-2 border-t border-[var(--line)] pt-3"
                        >
                            <AccountMenuContent
                                showCheckin={false}
                                signedIn
                                isDemo={isDemo}
                                displayName={
                                    liveUser?.fullName ||
                                    demoAccount?.displayName
                                }
                                email={liveUser?.email}
                                avatarUrl={liveUser?.avatarUrl}
                                loginHref="/login"
                                onSignOut={handleSignOut}
                                onNavigate={() => setMenuOpen(false)}
                            />
                        </div>
                    ) : (
                        <Link
                            className="block px-0 py-[12px] text-[14px]"
                            to="/login"
                            onClick={() => setMenuOpen(false)}
                        >
                            Log in
                        </Link>
                    )}
                </nav>
            }
        />
    );
}

const styles = {
    navWrap: [
        containerPresentation,
        'nav-wrap flex h-[90px] items-stretch [border-bottom-width:1px] [border-bottom-style:solid]',
        '[border-bottom-color:var(--line)] compact:h-[77px] short-view:h-14',
    ].join(' '),
    wordmark: [
        'wordmark inline-flex min-h-[44px] items-center text-[34px] leading-[1] font-[750] tracking-[-2px] gap-[9px]',
        'narrow:gap-[6px] compact:text-[31px]',
    ].join(' '),
    logoSlime: [
        'logo-slime [stroke:none] w-[36px] h-[32px] [image-rendering:pixelated] shrink-0 object-contain',
        'compact:w-[30px] compact:h-[28px]',
    ].join(' '),
    navActions: [
        'nav-actions ml-auto flex items-center gap-[20px] phone:gap-[8px]',
        'tablet:gap-[12px] mid-size:gap-[14px]',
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
    menuToggle: [
        'menu-toggle hidden [background-image:none] [background-color:initial] w-[42px] h-[42px] p-[10px]',
        'border-[1px] border-solid border-line compact:block compact:w-[44px]',
        'compact:h-[44px] compact:p-[8px]',
    ].join(' '),
    mobileMenu: [
        'mobile-menu max-h-[calc(100dvh_-_77px)] overflow-y-auto overscroll-contain bg-forest [background-image:none]',
        '[border-bottom-width:1px] [border-bottom-style:solid] [border-bottom-color:var(--line)]',
        'px-[28px] py-[16px] [&[hidden]]:hidden',
    ].join(' '),
} as const;
