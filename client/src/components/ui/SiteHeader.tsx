import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';

export type HeaderTab = {
    to: string;
    href?: string;
    label: string;
    matchPrefix?: string;
    matchPaths?: readonly string[];
    hash?: string;
};

export const APP_TABS: readonly HeaderTab[] = [
    { to: '/dashboard', label: 'Clearing' },
    { to: '/mimu-forms', label: 'Mimu forms', matchPrefix: '/mimu-forms' },
    {
        to: '/settings',
        label: 'Settings',
        matchPaths: ['/settings', '/account-settings'],
    },
];

export const GUEST_TABS: readonly HeaderTab[] = [
    {
        to: '/#how-it-works',
        href: '#how-it-works',
        label: 'How it works',
        hash: '#how-it-works',
    },
    {
        to: '/#meet-mimu',
        href: '#meet-mimu',
        label: 'Meet Mimu',
        hash: '#meet-mimu',
    },
    {
        to: '/#about',
        href: '#about',
        label: 'Our little story',
        hash: '#about',
    },
];

const SECTION_HASHES = GUEST_TABS.map((tab) => tab.hash).join(' ');

/** The landing page always shows its own section links, signed in or not. */
function tabsFor(signedIn: boolean, isHome: boolean): readonly HeaderTab[] {
    return isHome || !signedIn ? GUEST_TABS : APP_TABS;
}

/**
 * Follows which landing section the visitor is reading: the last one whose
 * top has passed a line a third of the way down the screen, or the last
 * one once the page is scrolled to the bottom. Null above the first section.
 */
function useActiveSection(sectionHashes: string, enabled: boolean) {
    const [active, setActive] = useState<string | null>(null);
    useEffect(() => {
        if (!enabled) return;
        const hashes = sectionHashes.split(' ');
        let frame = 0;
        const measure = () => {
            frame = 0;
            const line = window.innerHeight / 3;
            const atBottom =
                window.innerHeight + window.scrollY >=
                document.documentElement.scrollHeight - 2;
            let current: string | null = null;
            for (const hash of hashes) {
                const section = document.getElementById(hash.slice(1));
                if (!section) continue;
                if (section.getBoundingClientRect().top <= line) current = hash;
            }
            if (atBottom && window.scrollY > 0) {
                const last = hashes[hashes.length - 1];
                if (document.getElementById(last.slice(1))) current = last;
            }
            setActive(current);
        };
        const schedule = () => {
            if (!frame) frame = requestAnimationFrame(measure);
        };
        measure();
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule);
        return () => {
            if (frame) cancelAnimationFrame(frame);
            window.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
        };
    }, [sectionHashes, enabled]);
    return active;
}

function isTabActive(tab: HeaderTab, pathname: string, hash: string): boolean {
    if (tab.hash) return pathname === '/' && hash === tab.hash;
    if (tab.matchPaths) return tab.matchPaths.includes(pathname);
    if (tab.matchPrefix) {
        return (
            pathname === tab.matchPrefix ||
            pathname.startsWith(`${tab.matchPrefix}/`)
        );
    }
    return pathname === tab.to.split('#')[0];
}

export function AppTabs({
    signedIn,
    variant = 'bar',
    isHome = false,
    className = '',
}: {
    signedIn: boolean;
    variant?: 'bar' | 'row';
    isHome?: boolean;
    className?: string;
}) {
    const location = useLocation();
    const tabs = tabsFor(signedIn, isHome);
    const onLanding = isHome && location.pathname === '/';
    const section = useActiveSection(SECTION_HASHES, onLanding);
    const navClass =
        variant === 'bar'
            ? `desktop-nav flex h-full items-stretch gap-1 ${className}`.trim()
            : `flex h-11 items-stretch justify-between gap-1 overflow-x-auto border-b border-chrome-border px-3 [scrollbar-width:none] ${className}`.trim();

    return (
        <nav aria-label="Main navigation" className={navClass}>
            {tabs.map((tab) => {
                const active =
                    onLanding && tab.hash
                        ? section === tab.hash
                        : isTabActive(tab, location.pathname, location.hash);
                const itemClass = `relative flex items-center whitespace-nowrap px-3 text-[13px] font-medium transition-colors ${
                    variant === 'row'
                        ? 'flex-1 justify-center px-1 text-xs'
                        : ''
                } ${active ? 'text-mint' : 'text-chrome-soft hover:text-mint'}`;
                const underline = (
                    <span
                        aria-hidden="true"
                        className={`absolute inset-x-2 bottom-[-1px] h-0.5 rounded-full ${
                            active ? 'bg-mint' : 'bg-transparent'
                        }`}
                    />
                );

                if (isHome && tab.href) {
                    return (
                        <a
                            key={tab.to}
                            href={tab.href}
                            aria-current={active ? 'page' : undefined}
                            className={itemClass}
                        >
                            {tab.label}
                            {underline}
                        </a>
                    );
                }

                return (
                    <NavLink
                        key={tab.to}
                        to={tab.to}
                        aria-current={active ? 'page' : undefined}
                        className={itemClass}
                    >
                        {tab.label}
                        {underline}
                    </NavLink>
                );
            })}
        </nav>
    );
}

export function MobileTabLinks({
    signedIn,
    isHome = false,
    onSelect,
}: {
    signedIn: boolean;
    isHome?: boolean;
    onSelect: () => void;
}) {
    const tabs = tabsFor(signedIn, isHome);
    return (
        <>
            {tabs.map((tab) =>
                isHome && tab.href ? (
                    <a
                        className="block px-0 py-[12px] text-[14px]"
                        key={tab.to}
                        href={tab.href}
                        onClick={onSelect}
                    >
                        {tab.label}
                    </a>
                ) : (
                    <Link
                        className="block px-0 py-[12px] text-[14px]"
                        key={tab.to}
                        to={tab.to}
                        onClick={onSelect}
                    >
                        {tab.label}
                    </Link>
                ),
            )}
        </>
    );
}

export function SiteHeader({
    brand,
    tabs,
    caption,
    dewPill,
    actions,
    accountMenu,
    mobileToggle,
    checkinButton,
    subRow,
    mobileDrawer,
    notice,
    className = 'relative z-30 shrink-0 bg-forest/95',
    barClassName = 'flex h-[90px] items-stretch gap-4 border-b border-chrome-border px-[30px] compact:h-[77px] compact:px-4 short-view:h-14 [@media(max-height:450px)]:h-12 lg:gap-8',
    actionsClassName = 'ml-auto flex items-center gap-2 sm:gap-3',
    figmaLayer,
}: {
    brand: ReactNode;
    tabs?: ReactNode;
    caption?: ReactNode;
    dewPill?: ReactNode;
    actions?: ReactNode;
    accountMenu?: ReactNode;
    mobileToggle?: ReactNode;
    checkinButton?: ReactNode;
    subRow?: ReactNode;
    mobileDrawer?: ReactNode;
    notice?: ReactNode;
    className?: string;
    barClassName?: string;
    actionsClassName?: string;
    figmaLayer?: string;
}) {
    return (
        <header
            className={`theme-chrome ${className}`}
            data-figma-layer={figmaLayer}
        >
            <div
                className={`${barClassName} expanded:grid expanded:grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)]`}
            >
                <div className="flex shrink-0 items-center">{brand}</div>
                {tabs ? (
                    <div className="hidden h-full justify-center self-stretch expanded:flex">
                        {tabs}
                    </div>
                ) : caption ? (
                    <span className="hidden self-center text-xs text-chrome-muted sm:block">
                        {caption}
                    </span>
                ) : (
                    <span aria-hidden="true" />
                )}
                <div className={actionsClassName}>
                    {dewPill}
                    {actions}
                    {accountMenu}
                    {mobileToggle}
                    {checkinButton}
                </div>
            </div>
            {subRow}
            {mobileDrawer}
            {notice}
        </header>
    );
}
