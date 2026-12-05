import { Select } from '../components/ui/Select';
import { ThemeChoiceRow } from '../components/ui/ThemeControls';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, Download, Settings, UserRound } from 'lucide-react';
import {
    emptyProfile,
    type Preferences,
    type ProfileResponse,
} from '../../../shared/contracts';
import { MimuDoll } from '../components/mimu/MimuDoll';
import { asError, useServices } from '../app/Services';
import { resumeAfterProfile, returnDestination } from '../app/navigation';
import { clearGuestDraft, restoreGuestDraft } from '../lib/draft';
import { clearOAuthReturnTo, consumeOAuthReturnTo } from '../lib/auth';
import { clearStoredAiSuggestions } from '../lib/chat-session';
import { downloadReminder } from '../lib/reminder';
import { REMINDER_TIME_PATTERN } from '../../../shared/reminder';
import { ProfileSettingsCard } from './ProfileSettingsCard';
import {
    Dialog,
    DialogActions,
    Header,
    inputStyle,
    Loading,
    localToday,
    Notice,
    Page,
    paper,
    primary,
    quiet,
    SeatedMimu,
    secondary,
} from '../components/ui/primitives';

const DEMO_LOGIN = import.meta.env.VITE_DEMO_LOGIN === 'true';

export function LoginPage() {
    const {
        api,
        setAccount,
        account: currentAccount,
        authLoading: loading,
        accountLoading,
        liveSignedIn,
        signInWithGoogle,
    } = useServices();
    const demoLoginEnabled =
        DEMO_LOGIN || Boolean(currentAccount?.capabilities?.demoImpersonation);
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const destination = params.get('returnTo');
    const safeDestination = returnDestination(destination, '/dashboard');
    const hasUnsavedPreview =
        Boolean(destination) &&
        new URL(safeDestination, window.location.origin).searchParams.has(
            'preview',
        );
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    const [demoOpen, setDemoOpen] = useState(false);
    const restored = useRef(false);

    // After the OAuth redirect reloads this page with a live session, recover
    // the return destination or guest draft, route first-time users to
    // /welcome, and resume any in-progress check-in preview.
    useEffect(() => {
        if (loading || accountLoading || restored.current || !liveSignedIn)
            return;
        restored.current = true;
        const storedReturn = consumeOAuthReturnTo();
        clearOAuthReturnTo();
        const draft = restoreGuestDraft();
        if (draft) clearGuestDraft();
        const draftTarget = draft
            ? `/dashboard?session=${encodeURIComponent(draft.sessionId)}&preview=${encodeURIComponent(draft.previewId)}`
            : null;
        const needsSetup = Boolean(currentAccount?.needsProfileSetup);
        const fallback = needsSetup ? '/checkin' : '/dashboard';
        const target = returnDestination(
            destination || storedReturn || draftTarget,
            fallback,
        );
        if (needsSetup) {
            void navigate(`/welcome?returnTo=${encodeURIComponent(target)}`, {
                replace: true,
            });
            return;
        }
        let active = true;
        void resumeAfterProfile(api, target)
            .catch(() => target)
            .then((nextTarget) => {
                if (active) void navigate(nextTarget, { replace: true });
            });
        return () => {
            active = false;
        };
    }, [
        api,
        loading,
        accountLoading,
        liveSignedIn,
        currentAccount?.needsProfileSetup,
        navigate,
        destination,
    ]);

    async function handleGoogleSignIn() {
        if (demoLoginEnabled) {
            setDemoOpen(true);
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await signInWithGoogle(destination ? safeDestination : undefined);
        } catch (reason) {
            setError(asError(reason));
        } finally {
            setBusy(false);
        }
    }

    async function demoSignIn(mode: 'first' | 'returning') {
        setBusy(true);
        setError(null);
        try {
            const requested = destination
                ? returnDestination(destination)
                : null;
            const account = await api.signIn(mode);
            restored.current = true;
            setAccount(account);
            const target = returnDestination(
                requested,
                account.needsProfileSetup ? '/checkin' : '/dashboard',
            );
            navigate(
                account.needsProfileSetup
                    ? `/welcome?returnTo=${encodeURIComponent(target)}`
                    : await resumeAfterProfile(api, target),
            );
        } catch (reason) {
            setError(asError(reason));
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <Header />
            <main
                id="main"
                tabIndex={-1}
                className="grid min-h-[calc(100dvh-68px)] place-items-center overflow-hidden px-5 py-24"
            >
                <div className="relative w-full max-w-[420px]">
                    <SeatedMimu className="pointer-events-none absolute -right-4 -top-40 z-0 h-60 w-44 rotate-12 sm:-right-20 sm:-top-44 sm:h-64 sm:w-48" />
                    <section
                        className={
                            paper + ' relative z-10 py-10 text-center sm:py-12'
                        }
                    >
                        <h1 className="font-display text-4xl font-normal tracking-[-0.04em]">
                            Welcome to Miru.
                        </h1>
                        {loading || (liveSignedIn && accountLoading) ? (
                            <p className="mt-7 text-xs leading-relaxed">
                                Signing in…
                            </p>
                        ) : liveSignedIn ? (
                            <p className="mt-7 text-xs leading-relaxed">
                                Signed in. Returning to your clearing…
                            </p>
                        ) : (
                            <>
                                <button
                                    className={
                                        secondary +
                                        ' mt-7 w-full bg-paper-raised'
                                    }
                                    disabled={busy}
                                    onClick={() => void handleGoogleSignIn()}
                                >
                                    {busy
                                        ? 'Signing in…'
                                        : 'Continue with Google'}
                                </button>
                                <p className="mt-4 text-xs leading-relaxed">
                                    {demoLoginEnabled
                                        ? 'Demo only. Google sign-in is not connected.'
                                        : 'Google sign-in through Supabase. A unique account is created for each Google account.'}
                                </p>
                                <Link
                                    className={quiet + ' mt-4'}
                                    to={
                                        destination
                                            ? safeDestination
                                            : '/checkin'
                                    }
                                >
                                    {hasUnsavedPreview
                                        ? 'Back to my unsaved result'
                                        : 'Continue as a guest'}
                                </Link>
                            </>
                        )}
                        {error && <Notice error={error} />}
                    </section>
                </div>
            </main>
            {demoLoginEnabled && demoOpen && (
                <Dialog
                    title="Google sign-in demo"
                    onClose={() => setDemoOpen(false)}
                >
                    <p className="text-sm leading-relaxed">
                        This opens a local demo account. It does not contact
                        Google or create a real account. Demo data stays on this
                        server.
                    </p>
                    {error && <Notice error={error} />}
                    <DialogActions>
                        <button
                            className={secondary}
                            disabled={busy}
                            onClick={() => void demoSignIn('first')}
                        >
                            Preview first visit
                        </button>
                        <button
                            className={primary}
                            disabled={busy}
                            onClick={() => void demoSignIn('returning')}
                        >
                            {busy ? 'Opening…' : 'Preview returning visit'}
                        </button>
                    </DialogActions>
                </Dialog>
            )}
        </>
    );
}
function SettingsNav() {
    const tabClass = ({ isActive }: { isActive: boolean }) =>
        'relative inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-t-xl border border-b-0 px-2.5 py-2.5 text-xs transition-colors sm:gap-2 sm:px-4 ' +
        (isActive
            ? '-mb-px z-10 border-paper-border bg-paper font-semibold text-paper-ink'
            : 'border-chrome-border bg-chrome-raised font-medium text-chrome-muted hover:bg-forest-light hover:text-cream');

    return (
        <nav aria-label="Settings pages" className="flex items-end gap-1.5">
            <div className="flex min-w-0 items-end gap-1">
                <NavLink className={tabClass} to="/account-settings">
                    <UserRound
                        className="size-3.5 shrink-0 sm:size-4"
                        aria-hidden="true"
                    />
                    <span>Account settings</span>
                </NavLink>
                <NavLink className={tabClass} to="/settings">
                    <Settings
                        className="size-3.5 shrink-0 sm:size-4"
                        aria-hidden="true"
                    />
                    <span>Preferences</span>
                </NavLink>
            </div>
            <Link
                className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-chrome-muted transition-colors hover:bg-forest-light hover:text-mint sm:px-2.5"
                to="/dashboard"
                aria-label="Back to my clearing"
                title="Back to my clearing"
            >
                <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Back to my clearing</span>
            </Link>
        </nav>
    );
}
function AccountLayout({
    children,
    heading,
    caption,
}: {
    children: ReactNode;
    heading: string;
    caption?: string;
}) {
    return (
        <Page heading={heading} caption={caption}>
            <div className="mt-8 max-w-[760px]">
                <SettingsNav />
                <div>{children}</div>
            </div>
        </Page>
    );
}
export function ProfilePage() {
    const { api, account, signedIn, isDemo, signOut, setAccount } =
        useServices();
    const [profile, setProfile] = useState<ProfileResponse | null>(null);
    const [resetVersion, setResetVersion] = useState(0);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<Error | null>(null);
    const [clear, setClear] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    const [exportBusy, setExportBusy] = useState(false);
    const [exportError, setExportError] = useState<Error | null>(null);

    async function downloadAccountData() {
        setExportBusy(true);
        setExportError(null);
        try {
            const blob = await api.exportAccount();
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `miru-account-export-${localToday(account?.preferences.timeZone)}.json`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (reason) {
            setExportError(asError(reason));
        } finally {
            setExportBusy(false);
        }
    }
    useEffect(() => {
        if (!signedIn) {
            setLoading(false);
            return;
        }
        const controller = new AbortController();
        (async () => {
            setLoading(true);
            setLoadError(null);
            try {
                const loaded = await api.getProfile(controller.signal);
                if (!controller.signal.aborted) setProfile(loaded);
            } catch (reason) {
                if (!controller.signal.aborted) setLoadError(asError(reason));
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        })();
        return () => controller.abort();
    }, [api, signedIn]);
    return (
        <AccountLayout
            heading="Account settings"
            caption="Your profile and saved data."
        >
            <div>
                {!signedIn ? (
                    <section className="rounded-b-xl rounded-tr-xl border border-paper-border bg-paper p-5 text-paper-ink sm:p-7">
                        <h2 className="font-display text-2xl">
                            Your profile starts after sign-in.
                        </h2>
                        <p className="mt-3 text-sm leading-relaxed">
                            You can answer the check-in and see your result as a
                            guest. Log in when you want to save check-ins or add
                            optional profile details.
                        </p>
                        <Link
                            className={primary + ' mt-5'}
                            to="/login?returnTo=%2Faccount-settings"
                        >
                            Log in to continue
                        </Link>
                    </section>
                ) : loading ? (
                    <section className="rounded-b-xl rounded-tr-xl border border-paper-border bg-paper text-paper-ink">
                        <Loading shape="form" />
                    </section>
                ) : loadError ? (
                    <section className="rounded-b-xl rounded-tr-xl border border-paper-border bg-paper p-5 text-paper-ink sm:p-7">
                        <Notice error={loadError} />
                    </section>
                ) : (
                    profile && (
                        <ProfileSettingsCard
                            key={resetVersion}
                            initial={profile}
                            onSaved={setProfile}
                        />
                    )
                )}
            </div>
            <section className="mt-6 rounded-xl border border-chrome-border bg-chrome-raised p-5 text-cream sm:px-7">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="max-w-lg">
                        <h2 className="font-display text-2xl">
                            {isDemo ? 'Demo data' : 'Your data'}
                        </h2>
                        <p className="mt-2 text-xs leading-relaxed text-chrome-muted">
                            {isDemo
                                ? 'You are using a local demo account.'
                                : signedIn
                                  ? 'Your profile and saved check-ins are stored with your account.'
                                  : 'You are browsing as a guest.'}{' '}
                            Download a JSON copy of your profile, settings,
                            saved check-ins, Dew, items and badges, or clear
                            them.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <button
                            type="button"
                            data-export-account
                            className={secondary + ' gap-2'}
                            disabled={!signedIn || exportBusy}
                            onClick={() => void downloadAccountData()}
                        >
                            <Download className="size-4" aria-hidden="true" />
                            {exportBusy
                                ? 'Preparing…'
                                : 'Download all my data (JSON)'}
                        </button>
                        <button
                            type="button"
                            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-chrome-danger-edge/65 px-4 py-2 text-xs font-medium text-chrome-danger transition-colors hover:bg-chrome-danger-edge/15 disabled:cursor-not-allowed disabled:opacity-45"
                            disabled={!signedIn}
                            onClick={() => setClear(true)}
                        >
                            {isDemo ? 'Clear my demo data' : 'Clear my data'}
                        </button>
                    </div>
                </div>
                {exportError && <Notice error={exportError} />}
            </section>
            {clear && (
                <Dialog
                    title={
                        isDemo ? 'Clear your demo data?' : 'Clear your data?'
                    }
                    onClose={() => setClear(false)}
                >
                    <p className="text-sm leading-relaxed">
                        This deletes your profile, settings, saved check-ins,
                        Dew, items and badges
                        {isDemo ? ' from this demo server' : ''}. It cannot be
                        undone.
                    </p>
                    {error && <Notice error={error} />}
                    <DialogActions>
                        <button
                            className={primary}
                            disabled={busy}
                            onClick={async () => {
                                setBusy(true);
                                try {
                                    const nextAccount = await api.clearData();
                                    clearStoredAiSuggestions();
                                    setAccount(nextAccount);
                                    if (isDemo) await signOut();
                                    setClear(false);
                                    setProfile((current) => ({
                                        profile: emptyProfile,
                                        revision: 0,
                                        ageYears: null,
                                        measurementGuidance:
                                            current?.measurementGuidance ?? '',
                                    }));
                                    setResetVersion((version) => version + 1);
                                } catch (reason) {
                                    setError(asError(reason));
                                } finally {
                                    setBusy(false);
                                }
                            }}
                        >
                            {busy
                                ? 'Clearing…'
                                : isDemo
                                  ? 'Clear my demo data'
                                  : 'Clear my data'}
                        </button>
                        <button
                            className={secondary}
                            onClick={() => setClear(false)}
                        >
                            Keep my data
                        </button>
                    </DialogActions>
                </Dialog>
            )}
        </AccountLayout>
    );
}
const bodyProportions: {
    value: Preferences['bodyProportion'];
    label: string;
}[] = [
    { value: 'original', label: 'Original' },
    { value: 'chibi', label: 'Chibi' },
    { value: 'lanky', label: 'Lanky' },
    { value: 'stubby', label: 'Stubby' },
    { value: 'sprout', label: 'Sprout' },
];
const FALLBACK_TIME_ZONES = [
    'UTC',
    'Pacific/Honolulu',
    'America/Los_Angeles',
    'America/Denver',
    'America/Chicago',
    'America/New_York',
    'America/Sao_Paulo',
    'Europe/London',
    'Europe/Paris',
    'Europe/Berlin',
    'Asia/Dubai',
    'Asia/Kolkata',
    'Asia/Bangkok',
    'Asia/Singapore',
    'Asia/Manila',
    'Asia/Tokyo',
    'Asia/Seoul',
    'Australia/Sydney',
    'Pacific/Auckland',
];

function detectedBrowserTimeZone(): string {
    try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        return typeof tz === 'string' && tz.length > 0 ? tz : 'UTC';
    } catch {
        return 'UTC';
    }
}

function availableTimeZones(current: string | null): string[] {
    let zones: string[];
    try {
        const supported = (
            Intl as unknown as {
                supportedValuesOf?: (key: string) => string[];
            }
        ).supportedValuesOf?.('timeZone');
        zones =
            Array.isArray(supported) && supported.length > 0
                ? supported
                : FALLBACK_TIME_ZONES;
    } catch {
        zones = FALLBACK_TIME_ZONES;
    }
    const set = new Set<string>(['UTC', detectedBrowserTimeZone(), ...zones]);
    if (current) set.add(current);
    return [...set].sort((a, b) => a.localeCompare(b));
}

function PreferencesEditor({ initial }: { initial: Preferences }) {
    const { api, account, setAccount } = useServices();
    const [draft, setDraft] = useState(initial);
    const [busy, setBusy] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    return (
        <form
            className="overflow-hidden rounded-b-xl rounded-tl-xl rounded-tr-xl border border-paper-border bg-paper text-paper-ink shadow-sm"
            onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                setSaved(false);
                setError(null);
                try {
                    const next = await api.savePreferences(draft);
                    setDraft(next);
                    if (account) setAccount({ ...account, preferences: next });
                    setSaved(true);
                } catch (reason) {
                    setError(asError(reason));
                } finally {
                    setBusy(false);
                }
            }}
        >
            <fieldset
                className="divide-y divide-paper-border/60"
                disabled={busy}
            >
                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-7">
                    <div className="max-w-sm">
                        <label
                            htmlFor="pref-week-start"
                            className="block text-sm font-semibold"
                        >
                            Start my week on
                        </label>
                        <p className="mt-1 text-xs leading-relaxed text-paper-muted">
                            Controls how saved check-ins are grouped into weeks
                            in your history.
                        </p>
                    </div>
                    <div className="w-full sm:w-48">
                        <Select
                            id="pref-week-start"
                            className={inputStyle}
                            value={draft.weekStartsOn}
                            onChange={(event) => {
                                setSaved(false);
                                setDraft({
                                    ...draft,
                                    weekStartsOn: Number(event.target.value),
                                });
                            }}
                        >
                            {[
                                'Sunday',
                                'Monday',
                                'Tuesday',
                                'Wednesday',
                                'Thursday',
                                'Friday',
                                'Saturday',
                            ].map((day, i) => (
                                <option key={day} value={i}>
                                    {day}
                                </option>
                            ))}
                        </Select>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-7">
                    <div className="max-w-sm">
                        <label
                            htmlFor="pref-time-zone"
                            className="block text-sm font-semibold"
                        >
                            Time zone
                        </label>
                        <p className="mt-1 text-xs leading-relaxed text-paper-muted">
                            Determines which calendar day counts as today for
                            check-ins and edit locks. Detected:{' '}
                            {detectedBrowserTimeZone()}.
                        </p>
                    </div>
                    <div className="grid w-full gap-2 sm:w-64">
                        <Select
                            id="pref-time-zone"
                            className={inputStyle}
                            value={draft.timeZone ?? detectedBrowserTimeZone()}
                            onChange={(event) => {
                                setSaved(false);
                                setDraft({
                                    ...draft,
                                    timeZone: event.target.value,
                                });
                            }}
                        >
                            {availableTimeZones(draft.timeZone).map((zone) => (
                                <option key={zone} value={zone}>
                                    {zone}
                                </option>
                            ))}
                        </Select>
                        <button
                            type="button"
                            className={
                                quiet + ' min-h-8 justify-self-start px-0 py-1'
                            }
                            onClick={() => {
                                setSaved(false);
                                setDraft({
                                    ...draft,
                                    timeZone: detectedBrowserTimeZone(),
                                });
                            }}
                        >
                            Use browser time zone
                        </button>
                    </div>
                </div>

                <div data-reminder-settings className="px-5 py-1 sm:px-7">
                    <label className="relative flex min-h-16 cursor-pointer items-center justify-between gap-4 py-4">
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">
                                Remind me to check in
                            </span>
                            <span className="mt-0.5 block text-xs leading-relaxed text-paper-muted">
                                Off unless you turn it on. After your reminder
                                time, the clearing shows one gentle nudge if you
                                have not checked in that day. Turn it off any
                                time to pause it.
                            </span>
                        </span>
                        <input
                            type="checkbox"
                            role="switch"
                            aria-label="Remind me to check in"
                            className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                            checked={draft.reminderEnabled}
                            onChange={(event) => {
                                setSaved(false);
                                setDraft({
                                    ...draft,
                                    reminderEnabled: event.target.checked,
                                });
                            }}
                        />
                        <span
                            aria-hidden="true"
                            className="flex h-6 w-11 shrink-0 items-center rounded-full bg-bar-track p-0.5 transition-colors peer-checked:justify-end peer-checked:bg-paper-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-paper-accent-ink"
                        >
                            <span
                                className={`size-5 rounded-full shadow-sm transition-colors ${draft.reminderEnabled ? 'bg-paper-primary-ink' : 'bg-paper-raised'}`}
                            />
                        </span>
                    </label>
                    {draft.reminderEnabled && (
                        <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
                            <div>
                                <label
                                    htmlFor="pref-reminder-time"
                                    className="block text-sm font-semibold"
                                >
                                    Reminder time
                                </label>
                                <input
                                    id="pref-reminder-time"
                                    type="time"
                                    required
                                    className={inputStyle + ' mt-2 w-40'}
                                    value={draft.reminderTime}
                                    onChange={(event) => {
                                        setSaved(false);
                                        setDraft({
                                            ...draft,
                                            reminderTime: event.target.value,
                                        });
                                    }}
                                />
                            </div>
                            <div className="max-w-xs">
                                <button
                                    type="button"
                                    className={secondary}
                                    disabled={
                                        !REMINDER_TIME_PATTERN.test(
                                            draft.reminderTime,
                                        )
                                    }
                                    onClick={() =>
                                        downloadReminder(
                                            draft,
                                            localToday(draft.timeZone),
                                        )
                                    }
                                >
                                    Add to calendar
                                </button>
                                <p className="mt-2 text-xs leading-relaxed text-paper-muted">
                                    Downloads one daily event at this time on
                                    your device&apos;s clock. To stop it there,
                                    delete the event from your calendar.
                                </p>
                            </div>
                        </div>
                    )}
                </div>

                <div className="divide-y divide-paper-border/40 px-5 sm:px-7">
                    <label className="relative flex min-h-16 cursor-pointer items-center justify-between gap-4 py-4">
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">
                                Move to the next question after choosing
                            </span>
                            <span className="mt-0.5 block text-xs text-paper-muted">
                                Automatically advances during your check-in
                                after picking a choice.
                            </span>
                        </span>
                        <input
                            type="checkbox"
                            role="switch"
                            className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                            checked={draft.autoAdvance}
                            onChange={(event) => {
                                setSaved(false);
                                setDraft({
                                    ...draft,
                                    autoAdvance: event.target.checked,
                                });
                            }}
                        />
                        <span
                            aria-hidden="true"
                            className="flex h-6 w-11 shrink-0 items-center rounded-full bg-bar-track p-0.5 transition-colors peer-checked:justify-end peer-checked:bg-paper-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-paper-accent-ink"
                        >
                            <span
                                className={`size-5 rounded-full shadow-sm transition-colors ${draft.autoAdvance ? 'bg-paper-primary-ink' : 'bg-paper-raised'}`}
                            />
                        </span>
                    </label>

                    <label className="relative flex min-h-16 cursor-pointer items-center justify-between gap-4 py-4">
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">
                                Reduce interface motion
                            </span>
                            <span className="mt-0.5 block text-xs text-paper-muted">
                                Your system’s reduced-motion preference is
                                always respected.
                            </span>
                        </span>
                        <input
                            type="checkbox"
                            role="switch"
                            aria-checked={draft.reducedMotion}
                            className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                            checked={draft.reducedMotion}
                            onChange={(event) => {
                                setSaved(false);
                                setDraft({
                                    ...draft,
                                    reducedMotion: event.target.checked,
                                });
                            }}
                        />
                        <span
                            aria-hidden="true"
                            className="flex h-6 w-11 shrink-0 items-center rounded-full bg-bar-track p-0.5 transition-colors peer-checked:justify-end peer-checked:bg-paper-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-paper-accent-ink"
                        >
                            <span
                                className={`size-5 rounded-full shadow-sm transition-colors ${draft.reducedMotion ? 'bg-paper-primary-ink' : 'bg-paper-raised'}`}
                            />
                        </span>
                    </label>
                    <label className="relative flex min-h-16 cursor-pointer items-center justify-between gap-4 py-4">
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">
                                Don&apos;t include my check-ins in Clearing
                                Pulse
                            </span>
                            <span className="mt-0.5 block text-xs text-paper-muted">
                                Clearing Pulse shows anonymous, grouped trends
                                across at least 10 people and never includes
                                notes or personal details. Turn this on to leave
                                your check-ins out.
                            </span>
                        </span>
                        <input
                            type="checkbox"
                            role="switch"
                            aria-checked={draft.shareAnonymousPulse === false}
                            className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                            checked={draft.shareAnonymousPulse === false}
                            onChange={(event) => {
                                setSaved(false);
                                setDraft({
                                    ...draft,
                                    shareAnonymousPulse: !event.target.checked,
                                });
                            }}
                        />
                        <span
                            aria-hidden="true"
                            className="flex h-6 w-11 shrink-0 items-center rounded-full bg-bar-track p-0.5 transition-colors peer-checked:justify-end peer-checked:bg-paper-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-paper-accent-ink"
                        >
                            <span
                                className={`size-5 rounded-full shadow-sm transition-colors ${draft.shareAnonymousPulse === false ? 'bg-paper-primary-ink' : 'bg-paper-raised'}`}
                            />
                        </span>
                    </label>
                    <div className="flex flex-wrap items-center justify-between gap-4 py-4">
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">
                                Theme
                            </span>
                            <span className="mt-0.5 block text-xs text-paper-muted">
                                Light brightens the menus and pages. Mixed keeps
                                the forest menus with cream cards. Dark turns
                                every card deep pine. System picks Light or Dark
                                from your device. The clearing art stays dark in
                                every theme.
                            </span>
                        </span>
                        <div className="w-full sm:w-72">
                            <ThemeChoiceRow
                                tone="paper"
                                value={draft.theme}
                                onSelect={(theme) => {
                                    setSaved(false);
                                    setDraft({ ...draft, theme });
                                }}
                            />
                        </div>
                    </div>
                </div>

                <div className="px-5 py-5 sm:px-7">
                    <fieldset>
                        <legend className="text-sm font-semibold">
                            Mimu body shape
                        </legend>
                        <p className="mt-1 text-xs leading-relaxed text-paper-muted">
                            Changes how every Mimu is drawn for you. Your form
                            and build stay the same.
                        </p>
                        <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                            {bodyProportions.map(({ value, label }) => (
                                <label
                                    key={value}
                                    className="grid cursor-pointer justify-items-center gap-1.5 rounded-lg border border-paper-border bg-paper-raised p-2.5 text-xs font-medium transition-colors hover:border-paper-input has-[:checked]:border-paper-accent-ink has-[:checked]:bg-paper-accent has-[:checked]:ring-1 has-[:checked]:ring-paper-accent-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-paper-accent-ink"
                                >
                                    <input
                                        type="radio"
                                        name="body-proportion"
                                        className="sr-only"
                                        value={value}
                                        checked={draft.bodyProportion === value}
                                        onChange={() => {
                                            setSaved(false);
                                            setDraft({
                                                ...draft,
                                                bodyProportion: value,
                                            });
                                        }}
                                    />
                                    <MimuDoll
                                        rig={{
                                            code: 'RPCE',
                                            build: 'medium',
                                            alt: '',
                                        }}
                                        proportion={value}
                                        className="h-16 w-12"
                                    />
                                    {label}
                                </label>
                            ))}
                        </div>
                    </fieldset>
                </div>

                <div className="bg-paper-sunken/60 px-5 py-4 sm:px-7">
                    <p className="text-xs leading-relaxed text-paper-muted">
                        Signed-in accounts can view AI wellbeing suggestions and
                        chat on the dashboard.
                    </p>
                    {error && <Notice error={error} />}
                    {saved && <Notice>Preferences saved.</Notice>}
                    <div className="mt-3 flex justify-end">
                        <button className={primary} type="submit">
                            {busy ? 'Saving…' : 'Save preferences'}
                        </button>
                    </div>
                </div>
            </fieldset>
        </form>
    );
}
export function SettingsPage() {
    const { account, signedIn, authLoading } = useServices();
    return (
        <AccountLayout
            heading="Your preferences"
            caption="A few choices for your reflection space."
        >
            <div>
                {authLoading ? (
                    <section className="rounded-b-xl rounded-tl-xl rounded-tr-xl border border-paper-border bg-paper text-paper-ink">
                        <Loading shape="form" />
                    </section>
                ) : !signedIn ? (
                    <section className="rounded-b-xl rounded-tl-xl rounded-tr-xl border border-paper-border bg-paper p-5 text-paper-ink sm:p-7">
                        <h2 className="font-display text-2xl">
                            Preferences start after sign-in.
                        </h2>
                        <p className="mt-3 text-sm leading-relaxed">
                            Log in to save your week start and motion choices
                            with your account.
                        </p>
                        <Link
                            className={primary + ' mt-5'}
                            to="/login?returnTo=%2Fsettings"
                        >
                            Log in to continue
                        </Link>
                    </section>
                ) : account ? (
                    <PreferencesEditor initial={account.preferences} />
                ) : (
                    <section className="rounded-b-xl rounded-tl-xl rounded-tr-xl border border-paper-border bg-paper text-paper-ink">
                        <Loading shape="form" />
                    </section>
                )}
            </div>
        </AccountLayout>
    );
}
