import { Select } from '../components/ui/Select';
import {
    useEffect,
    useRef,
    useState,
    type FormEvent,
    type ReactNode,
} from 'react';
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, Settings, UserRound } from 'lucide-react';
import {
    emptyProfile,
    type Preferences,
    type Profile,
    type ProfileResponse,
} from '../../../shared/contracts';
import { MimuDoll } from '../components/mimu/MimuDoll';
import { asError, useServices } from '../app/Services';
import { resumeAfterProfile, returnDestination } from '../app/navigation';
import { clearGuestDraft, restoreGuestDraft } from '../lib/draft';
import { clearOAuthReturnTo, consumeOAuthReturnTo } from '../lib/auth';
import { ProfileSettingsCard } from './ProfileSettingsCard';
import {
    Dialog,
    DialogActions,
    Header,
    inputStyle,
    Loading,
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
            let requested = destination ? returnDestination(destination) : null;
            if (requested && !currentAccount?.signedIn) {
                const targetUrl = new URL(requested, window.location.origin);
                if (
                    targetUrl.pathname === '/checkin' &&
                    targetUrl.searchParams.has('week') &&
                    !targetUrl.searchParams.has('session') &&
                    !targetUrl.searchParams.has('retake')
                ) {
                    const draft = await api.startCheckin({
                        weekDate: targetUrl.searchParams.get('week')!,
                    });
                    targetUrl.searchParams.set('session', draft.id);
                    requested =
                        targetUrl.pathname + targetUrl.search + targetUrl.hash;
                }
            }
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
                                        secondary + ' mt-7 w-full bg-[#fffef4]'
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
        'relative inline-flex min-h-11 items-center gap-2 rounded-t-xl border border-b-0 px-4 py-2.5 text-xs transition-colors ' +
        (isActive
            ? '-mb-px z-10 border-[#b6c59b] bg-cream font-semibold text-ink'
            : 'border-[#496b60] bg-[#0d373b] font-medium text-[#c4d7c7] hover:bg-[#123c3f] hover:text-cream');

    return (
        <nav aria-label="Settings pages" className="flex items-end gap-1.5">
            <div className="flex items-end gap-1">
                <NavLink className={tabClass} to="/account-settings">
                    <UserRound className="size-4 shrink-0" aria-hidden="true" />
                    <span>Account settings</span>
                </NavLink>
                <NavLink className={tabClass} to="/settings">
                    <Settings className="size-4 shrink-0" aria-hidden="true" />
                    <span>Preferences</span>
                </NavLink>
            </div>
            <Link
                className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#c4d7c7] transition-colors hover:bg-[#123c3f] hover:text-mint"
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
    welcome = false,
    heading,
    caption,
}: {
    children: ReactNode;
    welcome?: boolean;
    heading: string;
    caption?: string;
}) {
    const { isDemo } = useServices();
    return welcome ? (
        <>
            <Header />
            <main
                id="main"
                tabIndex={-1}
                className={
                    paper +
                    ' mx-auto my-8 w-[calc(100%-32px)] max-w-[760px] sm:my-12'
                }
            >
                <h1 className="font-display text-4xl">{heading}</h1>
                <p className="mt-3 text-sm leading-relaxed">{caption}</p>
                <p className="mt-5 border-y border-[#b6c59b] py-4 text-xs leading-relaxed">
                    Your name and measurements are optional. You can update them
                    in Account settings.
                    {isDemo
                        ? ' Google identity is not connected in this demo.'
                        : ''}
                </p>
                {children}
            </main>
        </>
    ) : (
        <Page heading={heading} caption={caption}>
            <div className="mt-8 max-w-[760px]">
                <SettingsNav />
                <div>{children}</div>
            </div>
        </Page>
    );
}
function ProfileEditor({
    initial,
    welcome = false,
    onSaved,
}: {
    initial: ProfileResponse;
    welcome?: boolean;
    onSaved?: (next: ProfileResponse) => void;
}) {
    const { api, setAccount, refreshAccount } = useServices();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const [profile, setProfile] = useState<Profile>(initial.profile);
    const [revision, setRevision] = useState(initial.revision);
    const [ageYears, setAgeYears] = useState(initial.ageYears);
    const [heightUnit, setHeightUnit] = useState<'cm' | 'ft-in'>(
        initial.profile.height?.unit || 'cm',
    );
    const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>(
        initial.profile.weight?.unit || 'kg',
    );
    const [busy, setBusy] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    function change<K extends keyof Profile>(key: K, value: Profile[K]) {
        setSaved(false);
        setProfile((current) => ({ ...current, [key]: value }));
    }
    async function submit(event: FormEvent) {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const value = await api.saveProfile(profile, revision);
            setProfile(value.profile);
            setRevision(value.revision);
            setAgeYears(value.ageYears);
            onSaved?.(value);
            await refreshAccount();
            setSaved(true);
            if (welcome) {
                const target = returnDestination(params.get('returnTo'));
                navigate(await resumeAfterProfile(api, target));
            }
        } catch (reason) {
            setError(asError(reason));
        } finally {
            setBusy(false);
        }
    }
    const height = profile.height;
    return (
        <form
            onSubmit={(event) => void submit(event)}
            className={welcome ? 'mt-7' : paper + ' max-w-[720px]'}
        >
            <h2 className="font-display text-2xl">
                {welcome ? 'A little about you' : 'Your profile'}
            </h2>
            <p className="mb-6 mt-2 text-sm leading-relaxed">
                These details are optional. A complete measurement profile
                chooses Mimu’s build. Your weekly answers choose the form.
                Missing or unsupported measurements use a default build.
            </p>
            <fieldset disabled={busy} className="grid gap-5">
                <label className="grid gap-2 text-sm">
                    What should we call you?
                    <input
                        className={inputStyle}
                        autoComplete="nickname"
                        maxLength={60}
                        value={profile.displayName}
                        onChange={(event) =>
                            change('displayName', event.target.value)
                        }
                    />
                </label>
                <div className="grid gap-5 sm:grid-cols-2">
                    <label className="grid gap-2 text-sm">
                        Date of birth
                        <input
                            className={inputStyle}
                            type="date"
                            aria-label="Date of birth"
                            aria-describedby="dob-help"
                            autoComplete="bday"
                            value={profile.dateOfBirth || ''}
                            onChange={(event) =>
                                change(
                                    'dateOfBirth',
                                    event.target.value || null,
                                )
                            }
                        />
                        <span id="dob-help" className="text-xs">
                            Age is calculated from this date.
                            {ageYears !== null &&
                                ` Last saved age: ${ageYears} years.`}
                        </span>
                    </label>
                    <label className="grid gap-2 self-start text-sm">
                        WHO reference sex
                        <Select
                            className={inputStyle}
                            value={profile.referenceSex || ''}
                            onChange={(event) =>
                                change(
                                    'referenceSex',
                                    event.target.value === 'male'
                                        ? 'male'
                                        : event.target.value === 'female'
                                          ? 'female'
                                          : null,
                                )
                            }
                        >
                            <option value="">Prefer not to provide</option>
                            <option value="female">Female reference</option>
                            <option value="male">Male reference</option>
                        </Select>
                        <span className="text-xs leading-relaxed">
                            Used only for the sex-specific growth reference.
                        </span>
                    </label>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                    <div className="grid gap-2 text-sm">
                        <label htmlFor="height-unit">Height units</label>
                        <Select
                            id="height-unit"
                            className={inputStyle}
                            value={heightUnit}
                            onChange={(event) => {
                                const unit = event.target.value as
                                    | 'cm'
                                    | 'ft-in';
                                setHeightUnit(unit);
                                if (unit === 'ft-in') {
                                    if (height?.unit !== 'cm') return;
                                    const total = height.value / 2.54;
                                    const rounded = Math.round(total * 10) / 10;
                                    change('height', {
                                        unit: 'ft-in',
                                        feet: Math.floor(rounded / 12),
                                        inches:
                                            Math.round((rounded % 12) * 10) /
                                            10,
                                    });
                                } else
                                    change(
                                        'height',
                                        height?.unit === 'ft-in' &&
                                            height.feet + height.inches > 0
                                            ? {
                                                  unit: 'cm',
                                                  value:
                                                      Math.round(
                                                          (height.feet * 12 +
                                                              height.inches) *
                                                              2.54 *
                                                              10,
                                                      ) / 10,
                                              }
                                            : null,
                                    );
                            }}
                        >
                            <option value="cm">Centimetres</option>
                            <option value="ft-in">Feet and inches</option>
                        </Select>
                        {heightUnit === 'ft-in' ? (
                            <div className="grid grid-cols-2 gap-2">
                                <label className="grid gap-1 text-xs">
                                    Feet
                                    <input
                                        className={inputStyle}
                                        type="number"
                                        min={0}
                                        step={1}
                                        value={
                                            height?.unit === 'ft-in'
                                                ? height.feet
                                                : ''
                                        }
                                        onChange={(event) => {
                                            const raw = event.target.value;
                                            const currentInches =
                                                height?.unit === 'ft-in'
                                                    ? height.inches
                                                    : 0;
                                            if (
                                                raw === '' &&
                                                (height?.unit !== 'ft-in' ||
                                                    currentInches === 0)
                                            ) {
                                                change('height', null);
                                                return;
                                            }
                                            change('height', {
                                                unit: 'ft-in',
                                                feet: raw ? Number(raw) : 0,
                                                inches: currentInches,
                                            });
                                        }}
                                    />
                                </label>
                                <label className="grid gap-1 text-xs">
                                    Inches
                                    <input
                                        className={inputStyle}
                                        type="number"
                                        min={0}
                                        max={11.99}
                                        step="any"
                                        value={
                                            height?.unit === 'ft-in'
                                                ? height.inches
                                                : ''
                                        }
                                        onChange={(event) => {
                                            const raw = event.target.value;
                                            const currentFeet =
                                                height?.unit === 'ft-in'
                                                    ? height.feet
                                                    : 0;
                                            if (
                                                raw === '' &&
                                                (height?.unit !== 'ft-in' ||
                                                    currentFeet === 0)
                                            ) {
                                                change('height', null);
                                                return;
                                            }
                                            change('height', {
                                                unit: 'ft-in',
                                                feet: currentFeet,
                                                inches: raw ? Number(raw) : 0,
                                            });
                                        }}
                                    />
                                </label>
                            </div>
                        ) : (
                            <label className="grid gap-1 text-xs">
                                Height in centimetres
                                <input
                                    className={inputStyle}
                                    type="number"
                                    min={1}
                                    step="any"
                                    value={
                                        height?.unit === 'cm'
                                            ? height.value
                                            : ''
                                    }
                                    onChange={(event) =>
                                        change(
                                            'height',
                                            event.target.value
                                                ? {
                                                      unit: 'cm',
                                                      value: Number(
                                                          event.target.value,
                                                      ),
                                                  }
                                                : null,
                                        )
                                    }
                                />
                            </label>
                        )}
                    </div>
                    <div className="grid content-start gap-2 text-sm">
                        <label htmlFor="weight-unit">Weight units</label>
                        <Select
                            id="weight-unit"
                            className={inputStyle}
                            value={weightUnit}
                            onChange={(event) => {
                                const unit = event.target.value as 'kg' | 'lb';
                                setWeightUnit(unit);
                                change(
                                    'weight',
                                    profile.weight
                                        ? {
                                              unit,
                                              value:
                                                  Math.round(
                                                      profile.weight.value *
                                                          (unit ===
                                                          profile.weight.unit
                                                              ? 1
                                                              : unit === 'lb'
                                                                ? 2.2046226218
                                                                : 1 /
                                                                  2.2046226218) *
                                                          10,
                                                  ) / 10,
                                          }
                                        : null,
                                );
                            }}
                        >
                            <option value="kg">Kilograms</option>
                            <option value="lb">Pounds</option>
                        </Select>
                        <label className="grid gap-1 text-xs">
                            Weight in{' '}
                            {weightUnit === 'lb' ? 'pounds' : 'kilograms'}
                            <input
                                className={inputStyle}
                                type="number"
                                min={0.1}
                                step="any"
                                value={profile.weight?.value ?? ''}
                                onChange={(event) =>
                                    change(
                                        'weight',
                                        event.target.value
                                            ? {
                                                  unit:
                                                      profile.weight?.unit ||
                                                      weightUnit,
                                                  value: Number(
                                                      event.target.value,
                                                  ),
                                              }
                                            : null,
                                    )
                                }
                            />
                        </label>
                    </div>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                    <label className="grid gap-2 text-sm">
                        Measurement date
                        <input
                            className={inputStyle}
                            type="date"
                            value={profile.measuredOn || ''}
                            onChange={(event) =>
                                change('measuredOn', event.target.value || null)
                            }
                        />
                    </label>
                    <label className="grid gap-2 text-sm">
                        Measurement source
                        <Select
                            className={inputStyle}
                            value={profile.provenance}
                            onChange={(event) =>
                                change(
                                    'provenance',
                                    event.target.value as Profile['provenance'],
                                )
                            }
                        >
                            <option value="unknown">Not specified</option>
                            <option value="measured">Measured</option>
                            <option value="estimated">Estimated</option>
                        </Select>
                    </label>
                </div>
                <p className="text-xs leading-relaxed">
                    {initial.measurementGuidance} Date of birth stays in your
                    profile and is left out of results and exports. Profile
                    changes apply to new check-ins; saved weeks and retakes keep
                    their original context.
                </p>
                {error && <Notice error={error} />}
                {saved && <Notice>Profile saved.</Notice>}
                <div className="flex flex-wrap gap-3">
                    <button type="submit" className={primary}>
                        {busy
                            ? 'Saving…'
                            : welcome
                              ? 'Save profile and continue'
                              : 'Save profile'}
                    </button>
                    {welcome && (
                        <button
                            type="button"
                            className={secondary}
                            disabled={busy}
                            onClick={async () => {
                                setBusy(true);
                                setError(null);
                                try {
                                    setAccount(
                                        await api.skipProfileSetup(revision),
                                    );
                                    navigate(
                                        returnDestination(
                                            params.get('returnTo'),
                                        ),
                                    );
                                } catch (reason) {
                                    setError(asError(reason));
                                } finally {
                                    setBusy(false);
                                }
                            }}
                        >
                            Continue without measurements
                        </button>
                    )}
                    <button
                        type="button"
                        className={quiet}
                        onClick={() => {
                            setProfile({
                                ...profile,
                                dateOfBirth: null,
                                referenceSex: null,
                                height: null,
                                weight: null,
                                measuredOn: null,
                                provenance: 'unknown',
                            });
                            setSaved(false);
                        }}
                    >
                        Clear measurement fields
                    </button>
                </div>
            </fieldset>
        </form>
    );
}
export function ProfilePage({ welcome = false }: { welcome?: boolean }) {
    const { api, signedIn, isDemo, signOut, setAccount } = useServices();
    const [profile, setProfile] = useState<ProfileResponse | null>(null);
    const [resetVersion, setResetVersion] = useState(0);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<Error | null>(null);
    const [clear, setClear] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<Error | null>(null);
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
            welcome={welcome}
            heading={welcome ? 'Welcome to Miru.' : 'Account settings'}
            caption={
                welcome
                    ? 'A little space for your weekly reflections.'
                    : 'Your profile and saved data.'
            }
        >
            <div className={welcome ? 'mt-8' : ''}>
                {!signedIn ? (
                    <section className="rounded-b-xl rounded-tr-xl border border-[#b6c59b] bg-cream p-5 text-ink sm:p-7">
                        <h2 className="font-display text-2xl">
                            Your profile starts after sign-in.
                        </h2>
                        <p className="mt-3 text-sm leading-relaxed">
                            You can answer the check-in and see your result as a
                            guest. Log in when you want to save weeks or add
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
                    <section className="rounded-b-xl rounded-tr-xl border border-[#b6c59b] bg-cream text-ink">
                        <Loading />
                    </section>
                ) : loadError ? (
                    <section className="rounded-b-xl rounded-tr-xl border border-[#b6c59b] bg-cream p-5 text-ink sm:p-7">
                        <Notice error={loadError} />
                    </section>
                ) : (
                    profile &&
                    (welcome ? (
                        <ProfileEditor
                            key={resetVersion}
                            initial={profile}
                            welcome
                            onSaved={setProfile}
                        />
                    ) : (
                        <ProfileSettingsCard
                            key={resetVersion}
                            initial={profile}
                            onSaved={setProfile}
                        />
                    ))
                )}
            </div>
            {!welcome && (
                <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#496b60] bg-[#0d373b] p-5 text-cream sm:px-7">
                    <div className="max-w-lg">
                        <h2 className="font-display text-2xl">
                            {isDemo ? 'Demo data' : 'Your data'}
                        </h2>
                        <p className="mt-2 text-xs leading-relaxed text-[#c4d7c7]">
                            {isDemo
                                ? 'You are using a local demo account.'
                                : signedIn
                                  ? 'Your profile and saved weeks are stored with your account.'
                                  : 'You are browsing as a guest.'}{' '}
                            Clear your profile, settings and saved check-ins.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-[#e3a38c]/65 px-4 py-2 text-xs font-medium text-[#f5c7b8] transition-colors hover:bg-[#e3a38c]/15 disabled:cursor-not-allowed disabled:opacity-45"
                        disabled={!signedIn}
                        onClick={() => setClear(true)}
                    >
                        {isDemo ? 'Clear my demo data' : 'Clear my data'}
                    </button>
                </section>
            )}
            {clear && (
                <Dialog
                    title={
                        isDemo ? 'Clear your demo data?' : 'Clear your data?'
                    }
                    onClose={() => setClear(false)}
                >
                    <p className="text-sm leading-relaxed">
                        This deletes your profile, settings and saved check-ins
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
function PreferencesEditor({ initial }: { initial: Preferences }) {
    const { api, account, setAccount } = useServices();
    const [draft, setDraft] = useState(initial);
    const [busy, setBusy] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    return (
        <form
            className="overflow-hidden rounded-b-xl rounded-tl-xl rounded-tr-xl border border-[#b6c59b] bg-cream text-ink shadow-sm"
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
            <fieldset className="divide-y divide-[#b6c59b]/60" disabled={busy}>
                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-7">
                    <div className="max-w-sm">
                        <label
                            htmlFor="pref-week-start"
                            className="block text-sm font-semibold"
                        >
                            Start my week on
                        </label>
                        <p className="mt-1 text-xs leading-relaxed text-[#4b6359]">
                            Applies to new check-ins. Existing weeks keep their
                            dates. Time zone: Asia/Manila.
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

                <div className="divide-y divide-[#b6c59b]/40 px-5 sm:px-7">
                    <label className="relative flex min-h-16 cursor-pointer items-center justify-between gap-4 py-4">
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">
                                Move to the next question after choosing
                            </span>
                            <span className="mt-0.5 block text-xs text-[#4b6359]">
                                Automatically advances during your weekly
                                check-in after picking a choice.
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
                            className="flex h-6 w-11 shrink-0 items-center rounded-full bg-[#c7d1b6] p-0.5 transition-colors peer-checked:justify-end peer-checked:bg-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
                        >
                            <span
                                className={`size-5 rounded-full shadow-sm transition-colors ${draft.autoAdvance ? 'bg-mint' : 'bg-[#faf9ed]'}`}
                            />
                        </span>
                    </label>

                    <label className="relative flex min-h-16 cursor-pointer items-center justify-between gap-4 py-4">
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">
                                Reduce interface motion
                            </span>
                            <span className="mt-0.5 block text-xs text-[#4b6359]">
                                Your system’s reduced-motion preference is
                                always respected.
                            </span>
                        </span>
                        <input
                            type="checkbox"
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
                            className="flex h-6 w-11 shrink-0 items-center rounded-full bg-[#c7d1b6] p-0.5 transition-colors peer-checked:justify-end peer-checked:bg-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
                        >
                            <span
                                className={`size-5 rounded-full shadow-sm transition-colors ${draft.reducedMotion ? 'bg-mint' : 'bg-[#faf9ed]'}`}
                            />
                        </span>
                    </label>
                </div>

                <fieldset className="px-5 py-5 sm:px-7">
                    <legend className="text-sm font-semibold">
                        Mimu body shape
                    </legend>
                    <p className="mt-1 text-xs leading-relaxed text-[#4b6359]">
                        Changes how every Mimu is drawn for you. Your weekly
                        form and build stay the same.
                    </p>
                    <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                        {bodyProportions.map(({ value, label }) => (
                            <label
                                key={value}
                                className="grid cursor-pointer justify-items-center gap-1.5 rounded-lg border border-[#b6c59b] bg-[#faf9ed] p-2.5 text-xs font-medium transition-colors hover:border-[#73866a] has-[:checked]:border-ink has-[:checked]:bg-[#dce8c8]/80 has-[:checked]:ring-1 has-[:checked]:ring-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink"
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

                <div className="bg-[#ebe9d0]/60 px-5 py-4 sm:px-7">
                    <p className="text-xs leading-relaxed text-[#4b6359]">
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
            caption="A few choices for your weekly space."
        >
            <div>
                {authLoading ? (
                    <section className="rounded-b-xl rounded-tl-xl rounded-tr-xl border border-[#b6c59b] bg-cream text-ink">
                        <Loading />
                    </section>
                ) : !signedIn ? (
                    <section className="rounded-b-xl rounded-tl-xl rounded-tr-xl border border-[#b6c59b] bg-cream p-5 text-ink sm:p-7">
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
                    <section className="rounded-b-xl rounded-tl-xl rounded-tr-xl border border-[#b6c59b] bg-cream text-ink">
                        <Loading />
                    </section>
                )}
            </div>
        </AccountLayout>
    );
}
