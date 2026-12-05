import {
    Activity,
    ArrowRight,
    Backpack,
    BookOpen,
    CalendarDays,
    ChevronDown,
    Droplet,
    LogIn,
    LogOut,
    Menu,
    Settings,
    Sparkles,
    UserRound,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { Theme } from '../../../../shared/contracts';
import { useDewBalance } from '../../lib/dew';
import { ThemeChoiceRow } from './ThemeControls';

export function UserAvatar({
    avatarUrl,
    displayName,
    email,
    size = 'sm',
    className = '',
}: {
    avatarUrl?: string | null;
    displayName?: string | null;
    email?: string | null;
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    const showImage = Boolean(avatarUrl && failedUrl !== avatarUrl);
    const labelSource = (displayName || email || '').trim();
    const initial = labelSource ? labelSource[0].toUpperCase() : null;
    const dims =
        size === 'lg'
            ? 'size-11 text-base'
            : size === 'md'
              ? 'size-9 text-sm'
              : 'size-7 text-xs';

    return (
        <span
            className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-mint font-semibold text-ink ring-1 ring-cream/35 ${dims} ${className}`}
        >
            {showImage ? (
                <img
                    src={avatarUrl!}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="size-full object-cover"
                    onError={() => setFailedUrl(avatarUrl ?? null)}
                />
            ) : initial ? (
                <span aria-hidden="true">{initial}</span>
            ) : (
                <UserRound className="size-4" aria-hidden="true" />
            )}
        </span>
    );
}

const menuItemClass =
    'flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-cream transition-colors hover:bg-chrome-hover hover:text-mint';

export function AccountMenuContent({
    showCheckin = true,
    signedIn,
    isDemo = false,
    displayName,
    email,
    avatarUrl,
    loginHref,
    onSignOut,
    onError,
    onNavigate,
    onThemeSelect,
}: {
    showCheckin?: boolean;
    signedIn: boolean;
    isDemo?: boolean;
    displayName?: string | null;
    email?: string | null;
    avatarUrl?: string | null;
    loginHref: string;
    onSignOut: () => Promise<void>;
    onError?: (error: Error) => void;
    onNavigate: () => void;
    onThemeSelect?: (theme: Theme) => void;
}) {
    const resolvedName =
        displayName?.trim() || (isDemo ? 'Demo account' : 'Miru account');
    const resolvedSubtitle =
        email?.trim() || (isDemo ? 'Local demo session' : null);
    const dewBalance = useDewBalance({ signedIn, fetch: false });

    return (
        <>
            {signedIn && (
                <div className="mb-2 flex items-center gap-2.5 rounded-xl bg-forest-deep/75 p-2.5">
                    <UserAvatar
                        avatarUrl={avatarUrl}
                        displayName={resolvedName}
                        email={email}
                        size="md"
                    />
                    <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-cream">
                            {resolvedName}
                        </p>
                        {resolvedSubtitle && (
                            <p className="truncate text-[11px] text-sage">
                                {resolvedSubtitle}
                            </p>
                        )}
                    </div>
                </div>
            )}

            {showCheckin && (
                <Link
                    to="/checkin"
                    data-menu-checkin
                    onClick={onNavigate}
                    className="mb-2 flex min-h-11 items-center justify-between rounded-xl bg-mint px-3 text-xs font-semibold text-ink transition-colors hover:bg-mint-hover expanded:hidden"
                >
                    New check-in
                    <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
            )}

            <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-sage">
                Clearing
            </p>
            <div className="grid gap-0.5">
                <Link
                    className={menuItemClass}
                    to="/dashboard"
                    onClick={onNavigate}
                >
                    <BookOpen
                        className="size-4 text-mint/85"
                        aria-hidden="true"
                    />
                    Saved check-ins
                </Link>
                <Link
                    className={menuItemClass}
                    to="/history"
                    onClick={onNavigate}
                >
                    <CalendarDays
                        className="size-4 text-mint/85"
                        aria-hidden="true"
                    />
                    History
                </Link>
                <Link
                    className={menuItemClass}
                    to="/pulse"
                    onClick={onNavigate}
                >
                    <Activity
                        className="size-4 text-mint/85"
                        aria-hidden="true"
                    />
                    Clearing Pulse
                </Link>
                <Link
                    className={menuItemClass}
                    to="/mimu-forms"
                    onClick={onNavigate}
                >
                    <Sparkles
                        className="size-4 text-mint/85"
                        aria-hidden="true"
                    />
                    Mimu forms
                </Link>
                <Link
                    className={menuItemClass}
                    to="/camp-pack"
                    onClick={onNavigate}
                >
                    <Backpack
                        className="size-4 text-mint/85"
                        aria-hidden="true"
                    />
                    <span>Camp Pack</span>
                    {signedIn && dewBalance !== null && (
                        <span
                            data-menu-dew
                            className="ml-auto inline-flex items-center gap-1 rounded-full border border-chrome-border px-2 py-0.5 text-[11px] font-semibold tabular-nums text-cream"
                        >
                            <Droplet
                                className="size-3 text-mint"
                                aria-hidden="true"
                            />
                            {dewBalance}
                            <span className="sr-only"> Dew</span>
                        </span>
                    )}
                </Link>
            </div>

            <p className="px-2.5 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-wider text-sage">
                Account
            </p>
            <div className="grid gap-0.5">
                <Link
                    className={menuItemClass}
                    to="/settings"
                    onClick={onNavigate}
                >
                    <Settings
                        className="size-4 text-mint/85"
                        aria-hidden="true"
                    />
                    Preferences
                </Link>
                <Link
                    className={menuItemClass}
                    to="/account-settings"
                    onClick={onNavigate}
                >
                    <UserRound
                        className="size-4 text-mint/85"
                        aria-hidden="true"
                    />
                    Account settings
                </Link>
            </div>

            <div className="my-1.5 border-t border-chrome-border/70" />
            <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-sage">
                Theme
            </p>
            <div className="px-1 pb-1.5">
                <ThemeChoiceRow tone="dark" onSelect={onThemeSelect} />
            </div>
            <div className="my-1.5 border-t border-chrome-border/70" />

            {signedIn ? (
                <button
                    type="button"
                    className="flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-chrome-danger transition-colors hover:bg-chrome-danger-edge/15"
                    onClick={() => {
                        onNavigate();
                        onSignOut().catch((error: unknown) =>
                            onError?.(
                                error instanceof Error
                                    ? error
                                    : new Error('Could not sign out.'),
                            ),
                        );
                    }}
                >
                    <LogOut className="size-4" aria-hidden="true" />
                    {isDemo ? 'Sign out of demo' : 'Sign out'}
                </button>
            ) : (
                <Link
                    className={menuItemClass}
                    to={loginHref}
                    onClick={onNavigate}
                >
                    <LogIn className="size-4 text-mint/85" aria-hidden="true" />
                    Log in
                </Link>
            )}
        </>
    );
}

export function AccountMenu({
    showCheckin = true,
    signedIn,
    isDemo = false,
    displayName,
    email,
    avatarUrl,
    loginHref,
    onSignOut,
    onError,
    onThemeSelect,
    className = '',
}: {
    showCheckin?: boolean;
    signedIn: boolean;
    isDemo?: boolean;
    displayName?: string | null;
    email?: string | null;
    avatarUrl?: string | null;
    loginHref: string;
    onSignOut: () => Promise<void>;
    onError?: (error: Error) => void;
    onThemeSelect?: (theme: Theme) => void;
    className?: string;
}) {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const menuId = useId();
    const location = useLocation();

    useEffect(() => {
        setOpen(false);
    }, [location.pathname, location.search]);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) setOpen(false);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                setOpen(false);
                trigger.current?.focus();
            }
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    const resolvedName =
        displayName?.trim() || (isDemo ? 'Demo account' : 'Miru account');

    return (
        <div ref={root} className={`relative ${className}`.trim()}>
            <button
                ref={trigger}
                type="button"
                aria-expanded={open}
                aria-haspopup="menu"
                aria-controls={menuId}
                aria-label={signedIn ? 'Account menu' : 'Menu'}
                data-account-menu-trigger
                onClick={() => setOpen((current) => !current)}
                className={
                    signedIn
                        ? 'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-mint/40 bg-forest-light py-1 pl-1.5 pr-2.5 text-xs font-medium text-cream transition-colors hover:border-mint hover:bg-chrome-selected'
                        : 'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-chrome-edge/70 bg-forest-light/75 px-3 py-2 text-xs font-medium text-cream transition-colors hover:border-mint hover:bg-chrome-selected'
                }
            >
                {signedIn ? (
                    <UserAvatar
                        avatarUrl={avatarUrl}
                        displayName={resolvedName}
                        email={email}
                        size="sm"
                    />
                ) : (
                    <>
                        <Menu className="size-4" aria-hidden="true" />
                        <span className="sr-only sm:not-sr-only">Menu</span>
                    </>
                )}
                <ChevronDown
                    className={`size-3.5 text-mint transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                />
            </button>

            {open && (
                <nav
                    id={menuId}
                    aria-label="Account navigation"
                    className="absolute right-0 top-full z-40 mt-2 max-h-[calc(100dvh-76px)] w-64 overflow-y-auto overscroll-contain rounded-2xl border border-mint/20 bg-chrome-menu p-2 text-left text-cream shadow-2xl"
                >
                    <AccountMenuContent
                        showCheckin={showCheckin}
                        signedIn={signedIn}
                        isDemo={isDemo}
                        displayName={displayName}
                        email={email}
                        avatarUrl={avatarUrl}
                        loginHref={loginHref}
                        onSignOut={onSignOut}
                        onError={onError}
                        onNavigate={() => setOpen(false)}
                        onThemeSelect={onThemeSelect}
                    />
                </nav>
            )}
        </div>
    );
}
