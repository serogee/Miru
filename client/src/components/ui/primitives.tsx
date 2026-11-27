import { Menu, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import type { AssessmentResult } from '../../../../shared/contracts';
import { useServices } from '../../app/Services';
import { ApiFailure } from '../../integrations/contracts';
import logo from '../../assets/icons/mimu-logo-reflection.svg';
import seated from '../../assets/characters/mimu/mimu-camp-seated.png';

export const primary =
    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[5px] border border-transparent bg-mint px-5 py-3 text-center text-xs font-semibold leading-snug text-ink transition-colors hover:bg-[#dcf0c3] active:translate-y-px focus-visible:ring-2 focus-visible:ring-cream focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:cursor-not-allowed disabled:opacity-45';
export const secondary =
    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border border-current/60 px-4 py-2 text-xs font-medium hover:bg-current/10 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45';
export const quiet =
    'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 px-2 py-2 text-xs underline-offset-4 hover:underline active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45';
export const inputStyle =
    'min-h-11 w-full rounded-[4px] border border-[#73866a] bg-[#faf9ed] px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest';
export const paper =
    'rounded-[7px] border border-[#b6c59b] bg-cream p-5 text-ink sm:p-7';
export const title =
    'font-display text-[clamp(30px,3.5vw,48px)] font-normal leading-[1.1] tracking-[-0.045em]';

export function Brand() {
    return (
        <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 text-[30px] font-bold tracking-[-1.5px]"
            aria-label="Miru homepage"
        >
            <img
                src={logo}
                width={30}
                height={28}
                alt=""
                className="[image-rendering:pixelated]"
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
    const { signedIn, isDemo, signOut } = useServices();
    const location = useLocation();
    const loginHref = ['/login', '/register'].includes(location.pathname)
        ? '/login'
        : `/login?returnTo=${encodeURIComponent(location.pathname + location.search)}`;
    const [menuError, setMenuError] = useState<Error | null>(null);
    const menu = useRef<HTMLDetailsElement>(null);
    return (
        <header className="relative z-20 flex min-h-[68px] shrink-0 items-center gap-5 border-b border-[#496b60] px-4 sm:px-[30px]">
            <Brand />
            {caption && (
                <span className="hidden text-xs text-[#c4d7c7] sm:block">
                    {caption}
                </span>
            )}
            <div className="ml-auto flex items-center gap-2 sm:gap-4">
                {actions}
                {!simple && (
                    <details
                        ref={menu}
                        className="relative"
                        onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                                event.currentTarget.open = false;
                                event.currentTarget
                                    .querySelector('summary')
                                    ?.focus();
                            }
                        }}
                    >
                        <summary className={quiet + ' list-none'}>
                            <Menu className="size-4" aria-hidden="true" />
                            <span className="sr-only sm:not-sr-only">Menu</span>
                        </summary>
                        <nav
                            aria-label="Account navigation"
                            className="absolute right-0 top-full z-30 grid min-w-48 rounded-md border border-[#688878] bg-forest p-3 shadow-lg"
                            onClick={() => {
                                if (menu.current) menu.current.open = false;
                            }}
                        >
                            <Link className={quiet} to="/dashboard">
                                Saved check-ins
                            </Link>
                            <Link className={quiet} to="/mimu-forms">
                                Mimu forms
                            </Link>
                            <Link className={quiet} to="/settings">
                                Preferences
                            </Link>
                            <Link className={quiet} to="/account-settings">
                                Account settings
                            </Link>
                            {signedIn ? (
                                <button
                                    className={quiet}
                                    onClick={() => {
                                        signOut().catch((error: unknown) =>
                                            setMenuError(
                                                error instanceof Error
                                                    ? error
                                                    : new Error(
                                                          'Could not sign out.',
                                                      ),
                                            ),
                                        );
                                    }}
                                >
                                    {isDemo ? 'Sign out of demo' : 'Sign out'}
                                </button>
                            ) : (
                                <Link className={quiet} to={loginHref}>
                                    Log in
                                </Link>
                            )}
                        </nav>
                    </details>
                )}
            </div>
            {menuError && (
                <div className="absolute right-4 top-full max-w-sm">
                    <Notice
                        error={menuError}
                        onRetry={() => setMenuError(null)}
                    />
                </div>
            )}
        </header>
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
            className={`fixed inset-0 m-auto max-h-[88dvh] ${compact ? 'w-[min(92vw,560px)]' : 'w-[min(92vw,760px)]'} overflow-y-auto rounded-lg border border-[#8fa57e] bg-cream p-5 text-ink shadow-2xl backdrop:bg-black/60 sm:p-7`}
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
            className={`my-3 rounded border p-3 text-sm leading-relaxed ${error ? 'border-[#a96751] bg-[#fff1e2] text-[#703d2d]' : 'border-[#8fa57e] bg-[#e8ecd4] text-ink'}`}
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
    artwork: AssessmentResult['artwork'];
    className?: string;
    priority?: boolean;
    interactive?: boolean;
};
export function Portrait(props: PortraitProps) {
    return <PortraitImage key={props.artwork.url} {...props} />;
}
function PortraitImage({
    artwork,
    className = '',
    priority = false,
    interactive = true,
}: PortraitProps) {
    const { api } = useServices();
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    return failed ? (
        <div
            className={`grid place-items-center gap-2 p-2 text-center text-xs ${className}`}
        >
            <span>Artwork could not load.</span>
            {interactive && (
                <button
                    className={quiet}
                    onClick={() => {
                        setFailed(false);
                        setAttempt((n) => n + 1);
                    }}
                >
                    Retry artwork
                </button>
            )}
        </div>
    ) : (
        <img
            src={
                api.assetUrl(artwork.url) + (attempt ? `?retry=${attempt}` : '')
            }
            alt={artwork.alt}
            width={artwork.width}
            height={artwork.height}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            onError={() => setFailed(true)}
            className={`object-contain [image-rendering:pixelated] ${className}`}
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
                    <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#c4d7c7]">
                        {caption}
                    </p>
                )}
                {children}
            </main>
        </>
    );
}
export function weekLabel(start: string, end: string) {
    const format = (value: string) =>
        new Intl.DateTimeFormat('en-PH', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'UTC',
        }).format(new Date(value + 'T00:00:00Z'));
    return `${format(start)} - ${format(end)}`;
}
