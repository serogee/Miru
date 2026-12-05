import type { ReactNode } from 'react';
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
    { to: '/history', label: 'History' },
    { to: '/mimu-forms', label: 'Mimu forms', matchPrefix: '/mimu-forms' },
    { to: '/camp-pack', label: 'Camp Pack' },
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
    const tabs = signedIn ? APP_TABS : GUEST_TABS;
    const navClass =
        variant === 'bar'
            ? `desktop-nav flex h-full items-stretch gap-1 ${className}`.trim()
            : `flex h-11 items-stretch justify-between gap-1 overflow-x-auto border-b border-[#496b60] px-3 [scrollbar-width:none] ${className}`.trim();

    return (
        <nav aria-label="Main navigation" className={navClass}>
            {tabs.map((tab) => {
                const active = isTabActive(
                    tab,
                    location.pathname,
                    location.hash,
                );
                const itemClass = `relative flex items-center whitespace-nowrap px-3 text-[13px] font-medium transition-colors ${
                    variant === 'row'
                        ? 'flex-1 justify-center px-1 text-xs'
                        : ''
                } ${active ? 'text-mint' : 'text-[#d5e0d4] hover:text-mint'}`;
                const underline = (
                    <span
                        aria-hidden="true"
                        className={`absolute inset-x-2 bottom-[-1px] h-0.5 rounded-full ${
                            active ? 'bg-mint' : 'bg-transparent'
                        }`}
                    />
                );

                if (isHome && !signedIn && tab.href) {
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
    const tabs = signedIn ? APP_TABS : GUEST_TABS;
    return (
        <>
            {tabs.map((tab) =>
                isHome && !signedIn && tab.href ? (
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
    themeButton,
    dewPill,
    actions,
    accountMenu,
    mobileToggle,
    checkinButton,
    subRow,
    mobileDrawer,
    notice,
    className = 'relative z-30 shrink-0 bg-forest/95',
    barClassName = 'flex h-[90px] items-stretch gap-4 border-b border-[#496b60] px-[30px] compact:h-[77px] compact:px-4 short-view:h-14 [@media(max-height:450px)]:h-12 lg:gap-8',
    actionsClassName = 'ml-auto flex items-center gap-2 sm:gap-3',
    figmaLayer,
}: {
    brand: ReactNode;
    tabs?: ReactNode;
    caption?: ReactNode;
    themeButton?: ReactNode;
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
        <header className={className} data-figma-layer={figmaLayer}>
            <div className={barClassName}>
                <div className="flex shrink-0 items-center">{brand}</div>
                {tabs ? (
                    <div className="hidden h-full self-stretch expanded:flex">
                        {tabs}
                    </div>
                ) : (
                    caption && (
                        <span className="hidden self-center text-xs text-[#c4d7c7] sm:block">
                            {caption}
                        </span>
                    )
                )}
                <div className={actionsClassName}>
                    {themeButton}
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
