import { ArrowRight, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import type { MimuRig, Outfit, Theme } from '../../../../shared/contracts';
import { useServices } from '../../app/Services';
import { MimuDoll } from '../mimu/MimuDoll';
import { ApiFailure } from '../../integrations/contracts';
import { AccountMenu } from './AccountMenu';
import { DewPill } from './DewPill';
import { AppTabs, SiteHeader } from './SiteHeader';
import logo from '../../assets/icons/mimu-logo-reflection.svg';
import seated from '../../assets/characters/mimu/mimu-camp-seated.png';

export const primary =
    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[5px] border border-transparent bg-mint px-5 py-3 text-center text-xs font-semibold leading-snug text-ink transition-colors hover:bg-mint-hover active:translate-y-px focus-visible:ring-2 focus-visible:ring-cream focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:cursor-not-allowed disabled:opacity-45';
export const secondary =
    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border border-current/60 px-4 py-2 text-xs font-medium hover:bg-current/10 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45';
/** Secondary button on the clearing art: keeps a solid fill on hover so the art never shows through. */
export const secondaryOnArt =
    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border border-current/60 bg-forest px-4 py-2 text-xs font-medium text-cream hover:bg-chrome-selected hover:text-mint active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45';
export const quiet =
    'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 px-2 py-2 text-xs underline-offset-4 hover:underline active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45';
export const inputStyle =
    'min-h-11 w-full rounded-[4px] border border-paper-input bg-paper-raised px-3 py-2 text-sm text-paper-ink placeholder:text-paper-muted/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper-accent-ink';
export const paper =
    'rounded-[7px] border border-paper-border bg-paper p-5 text-paper-ink sm:p-7';
export const title =
    'font-display text-[clamp(30px,3.5vw,48px)] font-normal leading-[1.1] tracking-[-0.045em]';

export function Brand() {
    return (
        <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-[9px] text-[28px] font-[750] leading-none tracking-[-2px] min-[360px]:text-[31px] expanded:text-[34px] narrow:gap-[6px]"
            aria-label="Miru homepage"
        >
            <img
                src={logo}
                width={36}
                height={32}
                alt=""
                className="h-7 w-[30px] shrink-0 object-contain [image-rendering:pixelated] expanded:h-8 expanded:w-9"
            />
            <span>
                miru<span className="text-mint">.</span>
            </span>
        </Link>
    );
}
export function Header({
    caption,
    actions,
    simple = false,
}: {
    caption?: string;
    actions?: ReactNode;
    simple?: boolean;
}) {
    const { api, account, authUser, signedIn, isDemo, signOut, setAccount } =
        useServices();
    const location = useLocation();
    const loginHref = ['/login', '/register'].includes(location.pathname)
        ? '/login'
        : `/login?returnTo=${encodeURIComponent(location.pathname + location.search)}`;
    const [menuError, setMenuError] = useState<Error | null>(null);
    const hideCheckin =
        simple ||
        location.pathname === '/checkin' ||
        location.pathname === '/checkin-test';

    function handleThemeSelect(next: Theme) {
        if (!signedIn || !account || !api?.savePreferences) return;
        const nextPreferences = { ...account.preferences, theme: next };
        setAccount?.({ ...account, preferences: nextPreferences });
        api.savePreferences(nextPreferences).catch(() => {
            // Keep the locally chosen theme even if the background save fails.
        });
    }

    return (
        <SiteHeader
            brand={<Brand />}
            tabs={!simple ? <AppTabs signedIn={signedIn} /> : undefined}
            caption={simple ? caption : undefined}
            dewPill={
                !simple ? (
                    <DewPill className="hidden expanded:flex" />
                ) : undefined
            }
            actions={actions}
            accountMenu={
                !simple ? (
                    <AccountMenu
                        showCheckin={!hideCheckin}
                        signedIn={signedIn}
                        isDemo={isDemo}
                        displayName={account?.displayName || authUser?.fullName}
                        email={authUser?.email}
                        avatarUrl={authUser?.avatarUrl}
                        loginHref={loginHref}
                        onSignOut={signOut}
                        onError={setMenuError}
                        onThemeSelect={handleThemeSelect}
                    />
                ) : undefined
            }
            checkinButton={
                !hideCheckin ? (
                    <span className="hidden expanded:flex">
                        <Link
                            to="/checkin"
                            data-header-checkin
                            className={`${primary} gap-2.5 whitespace-nowrap`}
                        >
                            New check-in
                            <ArrowRight className="size-4" aria-hidden="true" />
                        </Link>
                    </span>
                ) : undefined
            }
            subRow={
                signedIn && !simple ? (
                    <div className="expanded:hidden">
                        <AppTabs signedIn variant="row" />
                    </div>
                ) : undefined
            }
            notice={
                menuError ? (
                    <div className="absolute right-4 top-full z-40 max-w-sm">
                        <Notice
                            error={menuError}
                            onRetry={() => setMenuError(null)}
                        />
                    </div>
                ) : undefined
            }
        />
    );
}
export function Dialog({
    title: label,
    children,
    onClose,
    compact = false,
}: {
    title: string;
    compact?: boolean;
    children: ReactNode;
    onClose: () => void;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const id = useId();
    useEffect(() => {
        const trigger =
            document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
        const element = ref.current;
        element?.showModal();
        return () => {
            element?.close();
            if (trigger?.isConnected) trigger.focus();
        };
    }, []);
    return (
        <dialog
            ref={ref}
            aria-labelledby={id}
            className={`theme-chrome fixed inset-0 m-auto max-h-[88dvh] ${compact ? 'w-[min(92vw,560px)]' : 'w-[min(92vw,760px)]'} overflow-y-auto rounded-lg border border-paper-border bg-paper p-5 text-paper-ink shadow-2xl backdrop:bg-black/60 sm:p-7`}
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            onClick={(event) => {
                if (event.target !== event.currentTarget) return;
                const rect = event.currentTarget.getBoundingClientRect();
                if (
                    event.clientX < rect.left ||
                    event.clientX > rect.right ||
                    event.clientY < rect.top ||
                    event.clientY > rect.bottom
                )
                    onClose();
            }}
        >
            <div className="mb-5 flex items-start justify-between gap-4">
                <h2
                    id={id}
                    className="font-display text-3xl font-normal leading-tight tracking-[-0.04em]"
                >
                    {label}
                </h2>
                <button
                    type="button"
                    className={quiet + ' -mt-2 shrink-0'}
                    aria-label="Close dialog"
                    onClick={onClose}
                >
                    <X aria-hidden="true" className="size-5" />
                </button>
            </div>
            {children}
        </dialog>
    );
}
export function DialogActions({ children }: { children: ReactNode }) {
    return (
        <div
            data-dialog-actions
            className="mt-5 flex flex-wrap items-center justify-end gap-3"
        >
            {children}
        </div>
    );
}
export function Notice({
    error,
    children,
    onRetry,
}: {
    error?: Error | null;
    children?: ReactNode;
    onRetry?: () => void;
}) {
    return (
        <div
            role={error ? 'alert' : 'status'}
            className={`my-3 rounded border p-3 text-sm leading-relaxed ${error ? 'border-paper-warn-border bg-paper-warn text-paper-warn-ink' : 'border-paper-border bg-paper-accent text-paper-ink'}`}
        >
            {error?.message || children}
            {error instanceof ApiFailure && error.detail.fieldErrors && (
                <ul className="mt-2 list-inside list-disc">
                    {Object.entries(error.detail.fieldErrors).map(
                        ([key, message]) => (
                            <li key={key}>{message}</li>
                        ),
                    )}
                </ul>
            )}
            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    className={quiet + ' ml-2 underline'}
                >
                    Try again
                </button>
            )}
        </div>
    );
}
export function Loading({
    message = 'Opening your clearing…',
}: {
    message?: string;
}) {
    return (
        <p role="status" className="p-8 text-sm">
            {message}
        </p>
    );
}
type PortraitProps = {
    rig: MimuRig;
    className?: string;
    /** Animates the main Mimu on a page. Lists and grids stay still. */
    animated?: boolean;
    outfit?: Outfit | null;
};
export function Portrait({
    rig,
    className = '',
    animated,
    outfit,
}: PortraitProps) {
    return (
        <MimuDoll
            rig={rig}
            className={className}
            animated={animated}
            outfit={outfit}
        />
    );
}
export function SeatedMimu({ className = '' }: { className?: string }) {
    return (
        <img
            src={seated}
            width={1304}
            height={1206}
            alt="Blue Mimu sitting quietly."
            className={`object-contain [image-rendering:pixelated] ${className}`}
        />
    );
}
export function Page({
    children,
    heading,
    caption,
}: {
    children: ReactNode;
    heading: string;
    caption?: string;
}) {
    return (
        <>
            <Header />
            <main
                id="main"
                tabIndex={-1}
                className="mx-auto w-full max-w-[1180px] px-5 py-10 sm:px-8 sm:py-14"
            >
                <h1 className={title}>{heading}</h1>
                {caption && (
                    <p className="mt-3 max-w-xl text-sm leading-relaxed text-chrome-muted">
                        {caption}
                    </p>
                )}
                {children}
            </main>
        </>
    );
}
export function entryDateLabel(entryDate: string) {
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(entryDate + 'T00:00:00Z'));
}

export function localToday(timeZone?: string | null): string {
    const resolved =
        timeZone ||
        (() => {
            try {
                return (
                    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
                );
            } catch {
                return 'UTC';
            }
        })();
    try {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: resolved,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(new Date());
    } catch {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: 'UTC',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(new Date());
    }
}

export function weekLabel(start: string, end: string) {
    const format = (value: string) =>
        new Intl.DateTimeFormat('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'UTC',
        }).format(new Date(value + 'T00:00:00Z'));
    return `${format(start)} - ${format(end)}`;
}
