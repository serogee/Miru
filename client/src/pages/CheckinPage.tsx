import { Select } from '../components/ui/Select';
import { Check, CircleHelp, LogOut, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useCheckinDraft } from '../app/useCheckinDraft';
import {
    hasUnsavedDraftChanges,
    IDLE_NAVIGATION_BLOCKER,
    isDraftLeaveLoss,
    NavigationGuard,
    type NavigationBlockerState,
} from '../app/navigationGuard';
import { asError, useServices } from '../app/Services';
import { ApiFailure } from '../integrations/contracts';
import {
    Dialog,
    DialogActions,
    entryDateLabel,
    Header,
    inputStyle,
    Loading,
    Notice,
    primary,
    quiet,
    secondary,
} from '../components/ui/primitives';

const tones: Record<string, string> = {
    rest: 'bg-[#719681]',
    feelings: 'bg-[#83a273]',
    pressure: 'bg-[#96aa73]',
    energy: 'bg-[#acb87c]',
    access: 'bg-[#6eaaa1]',
    'food-drinks': 'bg-[#84a58d]',
    movement: 'bg-[#9ab68e]',
};
const pillButton =
    'group inline-flex min-h-11 cursor-pointer items-center rounded focus-visible:outline-2 focus-visible:outline-cream disabled:cursor-not-allowed disabled:opacity-45';
const pillSurface =
    'inline-flex items-center gap-1.5 rounded-full border border-chrome-moss bg-chrome-notice px-2 py-1 text-[11px] text-cream group-hover:bg-chrome-hover';
const darkInput =
    'min-h-12 w-full max-w-md rounded-lg border border-chrome-edge bg-forest-light px-4 py-3 text-base text-cream placeholder:text-sage/75 focus-visible:border-mint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream';
export function CheckinPage() {
    const { api, account, setAccount, accountError, refreshAccount, isDemo } =
        useServices();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const sessionId = params.get('session');
    const retakeId = params.get('retake');
    const draft = useCheckinDraft(api, sessionId || 'opening');
    const {
        session,
        answers,
        note,
        error,
        setError,
        setAnswers,
        setNote,
        persist,
    } = draft;
    const [navState, setNavState] = useState<{
        index: number;
        direction: 'none' | 'forward' | 'back';
    }>({ index: 0, direction: 'none' });
    const index = navState.index;
    const direction = navState.direction;
    function goTo(nextIndex: number, animate = true) {
        setNavState((current) => ({
            index: nextIndex,
            direction:
                !animate || nextIndex === current.index
                    ? 'none'
                    : nextIndex > current.index
                      ? 'forward'
                      : 'back',
        }));
    }
    const [actionBusy, setBusy] = useState(false);
    const busy = actionBusy || draft.busy;
    const actionLock = useRef(false);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);
    const [submitting, setSubmitting] = useState(false);
    const [autoAdvance, setAutoAdvance] = useState(true);
    const auto = useRef(autoAdvance);
    useEffect(() => {
        if (account && mounted.current) {
            auto.current = account.preferences.autoAdvance;
            setAutoAdvance(account.preferences.autoAdvance);
        }
    }, [account]);
    const [preferenceError, setPreferenceError] = useState<Error | null>(null);
    const [preferenceBusy, setPreferenceBusy] = useState(false);
    const [dialog, updateDialog] = useState<
        'reset' | 'exit' | 'note' | 'help' | 'finish' | null
    >(null);
    function setDialog(value: typeof dialog) {
        if (value) draft.cancelNavigation();
        updateDialog(value);
    }
    async function saveAutoAdvance(value: boolean) {
        auto.current = value;
        setAutoAdvance(value);
        draft.cancelNavigation();
        setPreferenceError(null);
        setPreferenceBusy(true);
        try {
            if (account) {
                const preferences = await api.savePreferences({
                    ...account.preferences,
                    autoAdvance: value,
                });
                if (mounted.current) setAccount({ ...account, preferences });
            }
        } catch (reason) {
            if (mounted.current) setPreferenceError(asError(reason));
        } finally {
            if (mounted.current) setPreferenceBusy(false);
        }
    }
    const [attempt, setAttempt] = useState(0);
    const [ageGate, setAgeGate] = useState<{
        retakeId?: string;
    } | null>(null);
    const [ageInput, setAgeInput] = useState('');
    const [ageNotice, setAgeNotice] = useState<string | null>(null);
    const [requiredNotice, setRequiredNotice] = useState<string | null>(null);
    const guestAge = useRef<number | undefined>(undefined);
    const submitKey = useRef(crypto.randomUUID());
    const heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => {
        let active = true;
        setError(null);
        setAgeGate(null);
        setAgeNotice(null);
        setRequiredNotice(null);
        draft.load(null);
        (sessionId
            ? api.getCheckin(sessionId)
            : api.startCheckin({
                  retakeId: retakeId ?? undefined,
                  ageYears: guestAge.current,
              })
        )
            .then((value) => {
                if (!active) return;
                if (!sessionId) {
                    setParams({ session: value.id }, { replace: true });
                    return;
                }
                draft.load(value);
                setAnswers(value.answers);
                setNote(value.note);
                const firstEmpty = value.questions.findIndex(
                    (question) =>
                        !value.answers.some(
                            (answer) => answer.questionId === question.id,
                        ),
                );
                goTo(firstEmpty < 0 ? 0 : firstEmpty, false);
            })
            .catch((reason: unknown) => {
                if (!active) return;
                if (
                    reason instanceof ApiFailure &&
                    reason.detail.requiresAgeInput
                ) {
                    setAgeGate({
                        retakeId: retakeId ?? undefined,
                    });
                    return;
                }
                setError(asError(reason));
            });
        return () => {
            active = false;
        };
    }, [api, sessionId, retakeId, attempt]);
    useEffect(() => {
        heading.current?.focus({ preventScroll: true });
    }, [index]);
    const [blocker, setBlocker] = useState<NavigationBlockerState>(
        IDLE_NAVIGATION_BLOCKER,
    );
    const bypassGuard = useRef(false);
    useEffect(() => {
        bypassGuard.current = false;
    }, [sessionId, retakeId]);
    const hasUnsavedDraft = hasUnsavedDraftChanges(
        session,
        answers,
        note,
        Boolean(draft.pendingAdvance) || draft.busy,
    );
    useEffect(() => {
        if (blocker.state === 'blocked') draft.cancelNavigation(true);
    }, [blocker.state]);
    const navigationGuard = (
        <NavigationGuard
            warnBeforeUnload={hasUnsavedDraft}
            shouldBlock={(nextLocation) => {
                if (bypassGuard.current || !hasUnsavedDraft || !session)
                    return false;
                return isDraftLeaveLoss(nextLocation, session.id);
            }}
            onStateChange={setBlocker}
        />
    );
    async function retryOpening() {
        if (busy) return;
        setBusy(true);
        try {
            if (accountError) await refreshAccount();
            setAttempt((value) => value + 1);
        } finally {
            setBusy(false);
        }
    }
    const serviceUnavailable =
        error instanceof ApiFailure &&
        ['UNAVAILABLE', 'OFFLINE', 'TIMEOUT'].includes(error.detail.code);
    const existingEntry =
        error instanceof ApiFailure ? error.detail.existingEntry : undefined;
    const editLocked =
        error instanceof ApiFailure && Boolean(error.detail.editLocked);
    async function submitAgeGate(event: FormEvent) {
        event.preventDefault();
        if (!ageGate || actionLock.current) return;
        const trimmed = ageInput.trim();
        const parsed = Number(trimmed);
        if (
            !trimmed ||
            !Number.isInteger(parsed) ||
            parsed < 1 ||
            parsed > 120
        ) {
            setAgeNotice('Enter your age in whole years (13 or older).');
            return;
        }
        if (parsed < 13) {
            setAgeNotice(
                'Miru check-ins are currently designed for ages 13 and up.',
            );
            return;
        }
        actionLock.current = true;
        setBusy(true);
        setAgeNotice(null);
        setError(null);
        try {
            const next = await api.startCheckin({
                ageYears: parsed,
                retakeId: ageGate.retakeId,
            });
            guestAge.current = parsed;
            setAgeGate(null);
            setParams({ session: next.id }, { replace: true });
        } catch (reason) {
            if (reason instanceof ApiFailure && reason.detail.existingEntry) {
                setAgeGate(null);
                setError(reason);
            } else {
                setAgeNotice(asError(reason).message);
            }
        } finally {
            actionLock.current = false;
            setBusy(false);
        }
    }
    async function move(target: number, finish = false) {
        if (!session || actionBusy || actionLock.current) return;
        if (finish) {
            const missingRequired = session.questions.findIndex(
                (q) =>
                    !q.choices.some((choice) => choice.kind === 'not-sure') &&
                    !answers.some((answer) => answer.questionId === q.id),
            );
            if (missingRequired >= 0) {
                setDialog(null);
                setRequiredNotice(
                    'Answer every required question before finishing.',
                );
                goTo(missingRequired);
                return;
            }
        }
        actionLock.current = true;
        draft.cancelNavigation(true);
        const epoch = draft.generation.current;
        setBusy(true);
        setError(null);
        try {
            const finalAnswers = finish
                ? session.questions.map((question) => {
                      const existing = answers.find(
                          (answer) => answer.questionId === question.id,
                      );
                      if (existing) return existing;
                      const fallback = question.choices.find(
                          (choice) => choice.kind === 'not-sure',
                      );
                      if (!fallback) {
                          throw new Error(
                              'Answer every required question before finishing.',
                          );
                      }
                      return {
                          questionId: question.id,
                          choiceId: fallback.id,
                      };
                  })
                : answers;
            if (finish) {
                setSubmitting(true);
                setAnswers(finalAnswers);
            }
            const saved = await persist(finalAnswers);
            if (!saved || epoch !== draft.generation.current) return;
            if (finish) {
                const value = await api.submit(saved.id, {
                    answers: finalAnswers,
                    note,
                    expectedRevision: saved.revision,
                    idempotencyKey: submitKey.current,
                });
                if (epoch === draft.generation.current) {
                    bypassGuard.current = true;
                    navigate(
                        `/dashboard?session=${encodeURIComponent(saved.id)}&preview=${encodeURIComponent(value.previewId)}`,
                    );
                }
            } else goTo(target);
        } catch (reason) {
            if (epoch === draft.generation.current) setError(asError(reason));
        } finally {
            actionLock.current = false;
            setSubmitting(false);
            setBusy(false);
        }
    }
    async function next() {
        if (session)
            await move(
                Math.min(index + 1, session.questions.length - 1),
                index === session.questions.length - 1,
            );
    }
    const existingEntryDialog = existingEntry && !dialog && (
        <Dialog
            title="Today already has an entry"
            compact
            onClose={() => {
                setError(null);
                if (!session) navigate('/dashboard', { replace: true });
            }}
        >
            <p className="text-sm leading-relaxed">
                You already saved a check-in for{' '}
                {entryDateLabel(existingEntry.entryDate)}. You can update
                today&apos;s entry or view it on your dashboard.
            </p>
            <DialogActions>
                <Link
                    className={secondary}
                    to={`/dashboard?id=${encodeURIComponent(existingEntry.id)}`}
                >
                    View on dashboard
                </Link>
                <button
                    type="button"
                    className={primary}
                    onClick={() =>
                        setParams(
                            { retake: existingEntry.id },
                            { replace: true },
                        )
                    }
                >
                    Update today&apos;s entry
                </button>
            </DialogActions>
        </Dialog>
    );
    const editLockedDialog = session && editLocked && error && (
        <Dialog
            title="This past entry can no longer be edited"
            compact
            onClose={() => navigate('/dashboard', { replace: true })}
        >
            <p className="text-sm leading-relaxed">{error.message}</p>
            <DialogActions>
                <Link className={secondary} to="/dashboard">
                    Back to dashboard
                </Link>
                <button
                    type="button"
                    className={primary}
                    onClick={() => {
                        setError(null);
                        setDialog(null);
                        setParams({}, { replace: true });
                    }}
                >
                    Start today&apos;s check-in
                </button>
            </DialogActions>
        </Dialog>
    );
    if (!session)
        return (
            <>
                <Header />
                <main
                    id="main"
                    tabIndex={-1}
                    className="mx-auto max-w-xl px-5 py-16"
                >
                    <h1 className="font-display text-4xl">
                        {ageGate ? 'Before we begin' : 'Your check-in'}
                    </h1>
                    {ageGate ? (
                        <form
                            noValidate
                            data-age-gate
                            className="mt-6 grid gap-5"
                            onSubmit={(event) => void submitAgeGate(event)}
                        >
                            <p className="text-sm leading-relaxed text-chrome-soft">
                                Miru matches each check-in to an age-appropriate
                                set of questions (13-17 or 18+). Your answer is
                                only used to open this check-in and is not
                                saved.
                            </p>
                            <label className="grid gap-2 text-sm text-cream">
                                How old are you? (in years)
                                <input
                                    type="number"
                                    inputMode="numeric"
                                    min={13}
                                    max={120}
                                    step={1}
                                    autoFocus
                                    placeholder="e.g. 16"
                                    className={darkInput}
                                    disabled={busy}
                                    value={ageInput}
                                    onChange={(event) => {
                                        setAgeInput(event.target.value);
                                        if (ageNotice) setAgeNotice(null);
                                    }}
                                />
                            </label>
                            {ageNotice && <Notice>{ageNotice}</Notice>}
                            <div className="flex flex-wrap items-center gap-3">
                                <button
                                    type="submit"
                                    className={primary}
                                    disabled={busy}
                                >
                                    {busy ? 'Opening…' : 'Start check-in'}
                                </button>
                                <Link className={quiet} to="/">
                                    Back to homepage
                                </Link>
                            </div>
                            {account?.signedIn && (
                                <p className="text-xs leading-relaxed text-chrome-muted">
                                    Want to skip this next time?{' '}
                                    <Link
                                        to="/account-settings"
                                        className="text-mint underline underline-offset-4"
                                    >
                                        Save your date of birth in your profile
                                    </Link>
                                </p>
                            )}
                        </form>
                    ) : (
                        !existingEntry &&
                        (error ? (
                            <>
                                <Notice
                                    error={error}
                                    onRetry={
                                        busy || editLocked
                                            ? undefined
                                            : retryOpening
                                    }
                                />
                                {busy && <Loading message="Reconnecting…" />}
                                <div className="mt-4 flex flex-wrap items-center gap-3">
                                    {serviceUnavailable ? (
                                        <Link className={secondary} to="/">
                                            Back to homepage
                                        </Link>
                                    ) : editLocked ? (
                                        <>
                                            <button
                                                type="button"
                                                className={primary}
                                                disabled={busy}
                                                onClick={() => {
                                                    setError(null);
                                                    setParams(
                                                        {},
                                                        { replace: true },
                                                    );
                                                }}
                                            >
                                                Start today&apos;s check-in
                                            </button>
                                            <Link
                                                className={secondary}
                                                to="/dashboard"
                                            >
                                                Back to dashboard
                                            </Link>
                                        </>
                                    ) : (
                                        <>
                                            {sessionId && (
                                                <button
                                                    type="button"
                                                    className={primary}
                                                    disabled={busy}
                                                    onClick={() => {
                                                        setError(null);
                                                        setParams(
                                                            {},
                                                            { replace: true },
                                                        );
                                                    }}
                                                >
                                                    Start a new check-in
                                                </button>
                                            )}
                                            <Link
                                                className={secondary}
                                                to="/login"
                                            >
                                                {isDemo
                                                    ? 'Return to demo sign-in'
                                                    : 'Return to sign-in'}
                                            </Link>
                                            <Link
                                                className={quiet}
                                                to="/dashboard"
                                            >
                                                Back to dashboard
                                            </Link>
                                        </>
                                    )}
                                </div>
                            </>
                        ) : (
                            <Loading
                                message="Opening the questionnaire…"
                                shape="question"
                            />
                        ))
                    )}
                </main>
                {existingEntryDialog}
            </>
        );
    const question = session.questions[index];
    const category = session.categories.find(
        (item) => item.id === question.categoryId,
    )!;
    const selected = answers.find(
        (answer) => answer.questionId === question.id,
    )?.choiceId;
    const isRequiredQuestion = (item: (typeof session.questions)[number]) =>
        !item.choices.some((choice) => choice.kind === 'not-sure');
    const firstMissingRequiredIndex = session.questions.findIndex(
        (item) =>
            isRequiredQuestion(item) &&
            !answers.some((answer) => answer.questionId === item.id),
    );
    const missingRequiredCount = session.questions.filter(
        (item) =>
            isRequiredQuestion(item) &&
            !answers.some((answer) => answer.questionId === item.id),
    ).length;
    const missingOptionalCount = session.questions.filter(
        (item) =>
            !isRequiredQuestion(item) &&
            !answers.some((answer) => answer.questionId === item.id),
    ).length;
    const complete = answers.length === session.questions.length;
    const activeAutoAdvance =
        autoAdvance && draft.pendingAdvance?.questionId === question.id
            ? draft.pendingAdvance
            : null;
    const chooseAnswer = (choiceId: string) => {
        setRequiredNotice(null);
        submitKey.current = crypto.randomUUID();
        draft.choose(
            question.id,
            choiceId,
            () => {
                if (index < session.questions.length - 1) goTo(index + 1);
                else setDialog('finish');
            },
            () => auto.current,
        );
    };
    const renderChoice = (
        choice: (typeof question.choices)[number],
        position: number,
    ) => {
        const checked = selected === choice.id;
        const labelId = `${question.id}-${choice.id}-label`;
        const subInfoId = `${question.id}-${choice.id}-sub-info`;
        const color = ['#719681', '#83a273', '#96aa73', '#acb87c', '#c6e6a8'][
            position
        ];
        return (
            <label
                key={choice.id}
                data-choice-dimmed={busy && !checked ? 'true' : undefined}
                className={`group relative grid min-h-20 min-w-0 justify-items-center gap-2 rounded py-2 text-center text-[11px] text-cream transition-opacity duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-cream min-[360px]:text-xs sm:text-sm short-view:min-h-16 short-view:gap-1 short-view:py-1 ${busy ? 'cursor-not-allowed' : 'cursor-pointer'} ${busy && !checked ? 'opacity-45' : ''}`}
            >
                <input
                    type="radio"
                    className="absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                    disabled={busy}
                    name={question.id}
                    value={choice.id}
                    checked={checked}
                    aria-labelledby={labelId}
                    aria-describedby={choice.subInfo ? subInfoId : undefined}
                    onChange={() => chooseAnswer(choice.id)}
                />
                <svg
                    aria-hidden="true"
                    viewBox="0 0 36 20"
                    className={`h-7 w-12 origin-center overflow-visible sm:h-9 sm:w-16 lg:h-10 lg:w-[72px] short-view:h-7 short-view:w-12 ${checked ? 'animate-[miru-slime-pop_220ms_cubic-bezier(0.22,1,0.36,1)]' : ''}`}
                    shapeRendering="crispEdges"
                >
                    <path
                        d="M4 18V10h2V7h3V4h4V2h3V1h4v1h3v2h4v3h3v3h2v8h-4v1H8v-1Z"
                        fill={checked ? color : '#092f33'}
                        stroke={color}
                        strokeWidth="1.5"
                        className={`transition-colors duration-150 ${checked ? '' : 'group-hover:fill-[#234f4b]'}`}
                    />
                    <path
                        d="M12 9h2v3h-2zm10 0h2v3h-2Z"
                        fill={checked ? '#092f33' : '#f6f3dc'}
                        className="transition-colors duration-150"
                    />
                </svg>
                <span
                    className={`min-w-0 leading-tight ${checked ? 'font-semibold' : ''}`}
                >
                    <span id={labelId}>{choice.label}</span>
                    {choice.subInfo && (
                        <span
                            id={subInfoId}
                            className="mt-0.5 block text-[10px] font-normal text-chrome-muted sm:text-xs short-view:text-[10px]"
                        >
                            {choice.subInfo}
                        </span>
                    )}
                </span>
                {activeAutoAdvance?.choiceId === choice.id && (
                    <span
                        key={activeAutoAdvance.token}
                        aria-hidden="true"
                        data-autonext-progress="choice"
                        style={{ backgroundColor: color }}
                        className="pointer-events-none absolute inset-x-3 bottom-0.5 h-0.5 origin-left rounded-full animate-[miru-autonext-fill_400ms_linear_forwards]"
                    />
                )}
            </label>
        );
    };
    const notSureChoice = question.choices.find(
        (choice) => choice.kind === 'not-sure',
    );
    const hasHelp = Boolean(question.help?.trim());
    const dateText = entryDateLabel(session.entryDate);
    const lastQuestion = index === session.questions.length - 1;
    const renderDate = (className: string) => (
        <p
            data-checkin-date
            title={dateText}
            className={
                'flex items-center rounded-[4px] border border-chrome-edge bg-chrome-notice px-3 py-2 text-xs leading-relaxed text-cream ' +
                className
            }
        >
            <span className="block min-w-0 truncate">{dateText}</span>
        </p>
    );
    return (
        <div
            data-checkin-frame
            className="fixed inset-0 flex min-h-0 flex-col overflow-hidden"
        >
            <Header
                caption="A snapshot of your past 7 days"
                actions={
                    <>
                        <button
                            className={quiet + ' size-11 px-0 hover:text-mint'}
                            aria-label="Reset"
                            title="Reset"
                            disabled={actionBusy}
                            onPointerDown={() => draft.cancelNavigation(true)}
                            onClick={() => {
                                draft.cancelNavigation(true);
                                setDialog('reset');
                            }}
                        >
                            <RotateCcw className="size-4" aria-hidden="true" />
                        </button>
                        <button
                            className={secondary + ' gap-2 bg-chrome-notice'}
                            disabled={actionBusy}
                            onClick={() => setDialog('exit')}
                        >
                            <LogOut className="size-4" aria-hidden="true" />{' '}
                            Exit
                        </button>
                    </>
                }
                simple
            />
            <div className="flex min-h-0 flex-1">
                <aside className="hidden min-h-0 w-[232px] shrink-0 flex-col overflow-y-auto overscroll-contain border-r border-chrome-border px-4 py-5 md:flex">
                    <p className="text-xs text-chrome-muted">
                        Today&apos;s check-in
                    </p>
                    {renderDate('mt-2 w-full text-left md:px-2')}
                    <nav
                        aria-label="Check-in categories"
                        className="mt-4 grid gap-1"
                    >
                        {session.categories.map((item, number) => {
                            const questions = session.questions.filter(
                                (value) => value.categoryId === item.id,
                            );
                            const done = questions.every((value) =>
                                answers.some(
                                    (answer) => answer.questionId === value.id,
                                ),
                            );
                            return (
                                <button
                                    key={item.id}
                                    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded px-2 text-left text-sm hover:bg-chrome-hover disabled:opacity-50 ${item.id === category.id ? 'font-semibold text-cream' : 'text-chrome-muted'}`}
                                    onClick={() =>
                                        void move(
                                            session.questions.findIndex(
                                                (value) =>
                                                    value.categoryId ===
                                                    item.id,
                                            ),
                                        )
                                    }
                                    onPointerDown={() =>
                                        draft.cancelNavigation(true)
                                    }
                                    disabled={actionBusy}
                                    aria-current={
                                        item.id === category.id
                                            ? 'step'
                                            : undefined
                                    }
                                >
                                    <span
                                        className={`grid size-6 shrink-0 place-items-center rounded-sm border text-xs ${item.id === category.id ? 'border-mint bg-mint text-ink' : 'border-chrome-moss text-chrome-muted'}`}
                                    >
                                        {done ? (
                                            <Check
                                                className="size-4"
                                                aria-hidden="true"
                                            />
                                        ) : (
                                            number + 1
                                        )}
                                    </span>
                                    {item.label}
                                </button>
                            );
                        })}
                    </nav>
                    <p className="mt-auto pt-5 text-xs leading-relaxed text-chrome-muted">
                        There are no right answers.
                        <br />
                        Just your past 7 days, as they were.
                    </p>
                </aside>
                <main
                    id="main"
                    tabIndex={-1}
                    className="flex min-w-0 flex-1 flex-col"
                >
                    <fieldset
                        className="contents"
                        aria-labelledby="checkin-question"
                    >
                        <div className="shrink-0 px-4 pt-5 sm:px-8 sm:pt-8 md:px-10 short-view:pt-2 sm:short-view:pt-1">
                            {renderDate(
                                'mb-2 w-full md:hidden sm:short-view:mb-1 sm:short-view:py-1',
                            )}
                            <div className="mb-3 flex items-center justify-between gap-2 text-xs text-chrome-muted sm:short-view:mb-1">
                                <span className="hidden md:inline">
                                    {category.label}
                                </span>
                                <label className="md:hidden">
                                    <span className="sr-only">
                                        Question category
                                    </span>
                                    <Select
                                        aria-label="Question category"
                                        value={category.id}
                                        disabled={busy}
                                        className="max-w-[160px] cursor-pointer rounded border border-chrome-moss bg-forest px-2.5 py-1 text-cream sm:short-view:min-h-7 sm:short-view:py-0.5"
                                        onChange={(event) =>
                                            void move(
                                                session.questions.findIndex(
                                                    (item) =>
                                                        item.categoryId ===
                                                        event.target.value,
                                                ),
                                            )
                                        }
                                    >
                                        {session.categories.map((item) => (
                                            <option
                                                key={item.id}
                                                value={item.id}
                                            >
                                                {item.label}
                                            </option>
                                        ))}
                                    </Select>
                                </label>
                                <span className="shrink-0 whitespace-nowrap">
                                    Question {index + 1} of{' '}
                                    {session.questions.length}
                                </span>
                            </div>
                            <div
                                role="progressbar"
                                aria-label="Questions answered"
                                aria-valuenow={answers.length}
                                aria-valuemin={0}
                                aria-valuemax={session.questions.length}
                                aria-valuetext={`${answers.length} of ${session.questions.length} answered. Current group: ${category.label}.`}
                                className="sr-only"
                            />
                            <div
                                role="group"
                                aria-label="Jump to question"
                                className="flex gap-2 sm:gap-3"
                            >
                                {session.categories.map((group) => (
                                    <div
                                        key={group.id}
                                        data-progress-group={group.id}
                                        title={group.label}
                                        className="flex min-w-0 flex-1 gap-1"
                                    >
                                        {session.questions
                                            .filter(
                                                (item) =>
                                                    item.categoryId ===
                                                    group.id,
                                            )
                                            .map((item) => {
                                                const questionIndex =
                                                    session.questions.findIndex(
                                                        (candidate) =>
                                                            candidate.id ===
                                                            item.id,
                                                    );
                                                const answered = answers.some(
                                                    (answer) =>
                                                        answer.questionId ===
                                                        item.id,
                                                );
                                                return (
                                                    <button
                                                        key={item.id}
                                                        type="button"
                                                        data-question-progress={
                                                            item.id
                                                        }
                                                        data-answered={answered}
                                                        aria-label={`Question ${questionIndex + 1} of ${session.questions.length}${answered ? ' (answered)' : ''}`}
                                                        aria-current={
                                                            item.id ===
                                                            question.id
                                                                ? 'step'
                                                                : undefined
                                                        }
                                                        title={`Question ${questionIndex + 1} · ${group.label}`}
                                                        disabled={actionBusy}
                                                        onPointerDown={() =>
                                                            draft.cancelNavigation(
                                                                true,
                                                            )
                                                        }
                                                        onClick={() =>
                                                            void move(
                                                                questionIndex,
                                                            )
                                                        }
                                                        className={`relative h-1.5 min-w-0 flex-1 cursor-pointer rounded-full border-0 p-0 transition-[opacity,outline-color] duration-200 before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream disabled:cursor-not-allowed ${tones[group.id] || 'bg-mint'} ${answered || item.id === question.id ? '' : 'opacity-80'} ${item.id === question.id ? 'outline outline-offset-2 outline-cream' : ''} ${answered ? "after:absolute after:inset-px after:rounded-full after:bg-cream/80 after:content-['']" : ''}`}
                                                    />
                                                );
                                            })}
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div
                            data-question-panel
                            className="flex min-h-0 flex-1 items-center overflow-x-clip px-2 py-5 min-[380px]:px-4 sm:px-8 md:px-10 short-view:py-1.5 sm:short-view:py-1"
                        >
                            <div
                                key={question.id}
                                className={`mx-auto w-full max-w-[880px] ${
                                    direction === 'forward'
                                        ? 'animate-[miru-question-forward_180ms_cubic-bezier(0.22,1,0.36,1)]'
                                        : direction === 'back'
                                          ? 'animate-[miru-question-back_180ms_cubic-bezier(0.22,1,0.36,1)]'
                                          : ''
                                }`}
                            >
                                <p
                                    data-question-stem
                                    className={
                                        question.stem
                                            ? 'mb-2 text-xs text-chrome-muted short-view:mb-1'
                                            : 'mb-3 text-xs text-chrome-muted short-view:hidden'
                                    }
                                >
                                    {question.stem ||
                                        'Think about your past 7 days.'}
                                </p>
                                <h1
                                    id="checkin-question"
                                    ref={heading}
                                    tabIndex={-1}
                                    className="font-display text-[clamp(26px,3vw,40px)] font-normal leading-[1.2] tracking-[-0.035em] outline-none short-view:text-[clamp(20px,3vw,30px)] sm:short-view:text-[18px] sm:short-view:leading-[1.15]"
                                >
                                    {question.prompt}
                                </h1>
                                {requiredNotice && (
                                    <div className="mt-2">
                                        <Notice>{requiredNotice}</Notice>
                                    </div>
                                )}
                                {preferenceError && (
                                    <Notice
                                        error={preferenceError}
                                        onRetry={() =>
                                            void saveAutoAdvance(autoAdvance)
                                        }
                                    />
                                )}
                                <div
                                    id="question-choices"
                                    className="mt-2 min-w-0 sm:short-view:mt-1"
                                >
                                    <div className="grid auto-cols-fr grid-flow-col gap-1 sm:gap-3">
                                        {question.choices
                                            .filter(
                                                (choice) =>
                                                    choice.kind === 'frequency',
                                            )
                                            .map(renderChoice)}
                                    </div>
                                </div>
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 sm:short-view:mt-0.5">
                                    <div className="flex items-center gap-2">
                                        {hasHelp && (
                                            <button
                                                type="button"
                                                className={pillButton}
                                                onPointerDown={() =>
                                                    draft.cancelNavigation()
                                                }
                                                onClick={() =>
                                                    setDialog('help')
                                                }
                                            >
                                                <span className={pillSurface}>
                                                    <CircleHelp
                                                        className="size-3"
                                                        aria-hidden="true"
                                                    />
                                                    About this question
                                                </span>
                                            </button>
                                        )}
                                        {notSureChoice && (
                                            <button
                                                type="button"
                                                aria-pressed={
                                                    selected ===
                                                    notSureChoice.id
                                                }
                                                className={`${pillButton} min-w-11 ${selected === notSureChoice.id ? 'disabled:opacity-85' : ''}`}
                                                disabled={busy}
                                                onClick={() =>
                                                    chooseAnswer(
                                                        notSureChoice.id,
                                                    )
                                                }
                                                onPointerDown={() =>
                                                    draft.cancelNavigation(true)
                                                }
                                            >
                                                <span
                                                    className={`${pillSurface} relative overflow-hidden transition-colors duration-150 group-aria-pressed:border-mint group-aria-pressed:bg-mint group-aria-pressed:text-ink ${selected === notSureChoice.id ? 'animate-[miru-slime-pop_200ms_cubic-bezier(0.22,1,0.36,1)]' : ''}`}
                                                >
                                                    <span className="relative z-10">
                                                        Not sure
                                                    </span>
                                                    {activeAutoAdvance?.choiceId ===
                                                        notSureChoice.id && (
                                                        <span
                                                            key={
                                                                activeAutoAdvance.token
                                                            }
                                                            aria-hidden="true"
                                                            data-autonext-progress="choice"
                                                            className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left bg-ink/40 animate-[miru-autonext-fill_400ms_linear_forwards]"
                                                        />
                                                    )}
                                                </span>
                                            </button>
                                        )}
                                    </div>
                                    <label className="relative flex min-h-11 cursor-pointer items-center gap-2 text-xs text-chrome-muted">
                                        <input
                                            type="checkbox"
                                            role="switch"
                                            aria-label="Auto-next"
                                            aria-describedby="auto-next-description"
                                            className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                                            checked={autoAdvance}
                                            disabled={preferenceBusy}
                                            onChange={(event) =>
                                                void saveAutoAdvance(
                                                    event.target.checked,
                                                )
                                            }
                                        />
                                        <span
                                            aria-hidden="true"
                                            className="flex h-5 w-9 shrink-0 items-center rounded-full border border-chrome-moss bg-chrome-notice p-0.5 transition-colors duration-150 peer-checked:justify-end peer-checked:bg-mint peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cream"
                                        >
                                            <span className="size-3 rounded-full bg-chrome-moss" />
                                        </span>
                                        Auto-next
                                        <span
                                            id="auto-next-description"
                                            className="sr-only"
                                        >
                                            Move to the next question after
                                            choosing. Skipped questions stay
                                            blank until you choose Finish.
                                        </span>
                                    </label>
                                </div>
                            </div>
                        </div>
                        {lastQuestion && (
                            <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 sm:px-8 md:px-10 short-view:pb-1">
                                <button
                                    type="button"
                                    className={pillButton + ' shrink-0'}
                                    disabled={busy}
                                    onPointerDown={() =>
                                        draft.cancelNavigation()
                                    }
                                    onClick={() => setDialog('note')}
                                >
                                    <span className={pillSurface}>
                                        {note
                                            ? 'Edit check-in note'
                                            : 'Add a check-in note'}
                                    </span>
                                </button>
                                {!complete && (
                                    <p className="text-right text-[10px] leading-snug text-chrome-muted min-[360px]:text-[11px]">
                                        {missingRequiredCount > 0
                                            ? `Answer ${missingRequiredCount === 1 ? '1 remaining required question' : `${missingRequiredCount} remaining required questions`} before finishing.`
                                            : 'Skipped questions will be recorded as Not sure when you finish.'}
                                    </p>
                                )}
                            </div>
                        )}
                        {question.citationText && (
                            <p
                                data-question-citation
                                className="shrink-0 px-4 pb-2 text-[11px] leading-snug text-chrome-muted/80 sm:px-8 md:px-10 short-view:pb-1"
                            >
                                {question.referenceId ? (
                                    <Link
                                        to={`/references?release=${encodeURIComponent(session.releaseId)}#${encodeURIComponent(question.referenceId)}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="underline-offset-2 hover:text-cream hover:underline"
                                    >
                                        {question.citationText}
                                    </Link>
                                ) : (
                                    question.citationText
                                )}
                            </p>
                        )}
                        <footer className="shrink-0 border-t border-chrome-border px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-8 md:px-10 short-view:pt-1 short-view:pb-1">
                            <span role="status" className="sr-only">
                                {busy ? 'Saving your response' : ''}
                            </span>
                            <div className="flex items-center justify-end gap-2">
                                <button
                                    className={
                                        secondary +
                                        ' px-3 sm:short-view:min-h-9 sm:short-view:py-1.5'
                                    }
                                    onPointerDown={() =>
                                        draft.cancelNavigation(true)
                                    }
                                    disabled={actionBusy || index === 0}
                                    onClick={() => void move(index - 1)}
                                >
                                    Previous
                                </button>
                                <button
                                    key={
                                        lastQuestion &&
                                        selected &&
                                        !busy &&
                                        !activeAutoAdvance &&
                                        !dialog
                                            ? `finish-ready-${selected}`
                                            : 'next-action'
                                    }
                                    className={`${primary} relative min-w-24 overflow-hidden px-3 sm:min-w-28 sm:short-view:min-h-9 sm:short-view:py-1.5 ${lastQuestion && selected && !busy && !activeAutoAdvance && !dialog ? 'animate-[miru-finish-ready_360ms_ease-out]' : ''}`}
                                    onPointerDown={() =>
                                        draft.cancelNavigation(true)
                                    }
                                    disabled={actionBusy}
                                    onClick={() => void next()}
                                >
                                    {activeAutoAdvance && (
                                        <span
                                            key={activeAutoAdvance.token}
                                            aria-hidden="true"
                                            data-autonext-progress="next"
                                            className="pointer-events-none absolute inset-0 origin-left bg-ink/15 animate-[miru-autonext-fill_400ms_linear_forwards]"
                                        />
                                    )}
                                    <span className="relative z-10">
                                        {busy
                                            ? submitting
                                                ? 'Finishing…'
                                                : 'Saving…'
                                            : lastQuestion
                                              ? 'Finish'
                                              : 'Next'}
                                    </span>
                                </button>
                            </div>
                        </footer>
                    </fieldset>
                </main>
            </div>
            {existingEntryDialog}
            {error && !dialog && !existingEntry && !editLocked && (
                <Dialog
                    title="Your check-in is still here"
                    onClose={() => setError(null)}
                >
                    <Notice
                        error={error}
                        onRetry={() => {
                            setError(null);
                            void persist().catch((reason) =>
                                setError(asError(reason)),
                            );
                        }}
                    />
                    <DialogActions>
                        <button
                            className={primary}
                            onClick={() => setError(null)}
                        >
                            Keep answering
                        </button>
                    </DialogActions>
                </Dialog>
            )}
            {ageGate && !dialog && (
                <Dialog
                    title="Before opening this check-in"
                    compact
                    onClose={() => {
                        setAgeGate(null);
                        setAgeNotice(null);
                    }}
                >
                    <form
                        noValidate
                        data-age-gate
                        className="grid gap-4"
                        onSubmit={(event) => void submitAgeGate(event)}
                    >
                        <p className="text-sm leading-relaxed">
                            Enter your age in whole years (13 or older) to match
                            the questionnaire for this check-in. Your answer is
                            not saved.
                        </p>
                        <label className="grid gap-2 text-sm">
                            Age in years
                            <input
                                type="number"
                                inputMode="numeric"
                                min={13}
                                max={120}
                                step={1}
                                className={inputStyle}
                                disabled={busy}
                                value={ageInput}
                                onChange={(event) => {
                                    setAgeInput(event.target.value);
                                    if (ageNotice) setAgeNotice(null);
                                }}
                            />
                        </label>
                        {ageNotice && <Notice>{ageNotice}</Notice>}
                        <DialogActions>
                            <button
                                type="button"
                                className={secondary}
                                disabled={busy}
                                onClick={() => {
                                    setAgeGate(null);
                                    setAgeNotice(null);
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className={primary}
                                disabled={busy}
                            >
                                {busy ? 'Opening…' : 'Open check-in'}
                            </button>
                        </DialogActions>
                    </form>
                </Dialog>
            )}
            {dialog === 'help' && hasHelp ? (
                <Dialog
                    title="About this question"
                    compact
                    onClose={() => setDialog(null)}
                >
                    <p className="font-display text-xl">{question.prompt}</p>
                    <p className="mt-4 text-sm leading-relaxed">
                        {question.help}
                    </p>
                </Dialog>
            ) : dialog === 'note' ? (
                <Dialog
                    title="Anything else about your past 7 days?"
                    onClose={() => setDialog(null)}
                >
                    <label className="grid gap-3 text-sm">
                        Check-in note
                        <span className="text-xs">
                            Optional, up to 5,000 characters.
                        </span>
                        <textarea
                            maxLength={5000}
                            value={note}
                            onChange={(event) => {
                                setNote(event.target.value);
                                submitKey.current = crypto.randomUUID();
                            }}
                            className={inputStyle + ' min-h-32 resize-y'}
                        />
                    </label>
                    {error && <Notice error={error} />}
                    <DialogActions>
                        <button
                            className={primary}
                            disabled={busy}
                            onClick={async () => {
                                setBusy(true);
                                setError(null);
                                try {
                                    await persist();
                                    setDialog(null);
                                } catch (reason) {
                                    setError(asError(reason));
                                } finally {
                                    setBusy(false);
                                }
                            }}
                        >
                            {busy ? 'Saving…' : 'Keep note'}
                        </button>
                    </DialogActions>
                </Dialog>
            ) : dialog === 'finish' ? (
                <Dialog
                    title="Ready to finish your check-in?"
                    compact
                    onClose={() => {
                        if (busy) return;
                        setError(null);
                        setDialog(null);
                    }}
                >
                    <p className="text-sm leading-relaxed">
                        {missingRequiredCount > 0
                            ? `You still have ${missingRequiredCount === 1 ? '1 required question' : `${missingRequiredCount} required questions`} left to answer before finishing.`
                            : complete
                              ? "You've answered every question. Proceed to see your reflection, or stay here to review your answers or add a check-in note."
                              : `You've reached the last question. ${missingOptionalCount === 1 ? '1 skipped question' : `${missingOptionalCount} skipped questions`} will be recorded as Not sure if you proceed, or you can stay here to review or add a check-in note.`}
                    </p>
                    {error && <Notice error={error} />}
                    <DialogActions>
                        <button
                            type="button"
                            className={secondary}
                            disabled={busy}
                            onClick={() => {
                                setError(null);
                                setDialog(null);
                            }}
                        >
                            Stay and review
                        </button>
                        {missingRequiredCount > 0 ? (
                            <button
                                type="button"
                                className={primary}
                                disabled={busy}
                                onClick={() => {
                                    setError(null);
                                    setDialog(null);
                                    setRequiredNotice(
                                        'Answer every required question before finishing.',
                                    );
                                    if (firstMissingRequiredIndex >= 0) {
                                        goTo(firstMissingRequiredIndex);
                                    }
                                }}
                            >
                                Go to unanswered question
                            </button>
                        ) : (
                            <button
                                type="button"
                                className={primary}
                                disabled={busy}
                                onClick={() => void move(index, true)}
                            >
                                {busy ? 'Finishing…' : 'Finish check-in'}
                            </button>
                        )}
                    </DialogActions>
                </Dialog>
            ) : (
                dialog && (
                    <Dialog
                        title={
                            dialog === 'reset'
                                ? 'Start this check-in again?'
                                : 'Leave your check-in?'
                        }
                        onClose={() => setDialog(null)}
                    >
                        <p className="text-sm leading-relaxed">
                            {dialog === 'reset'
                                ? 'This clears the answers in this draft. Your saved check-ins stay as they are.'
                                : 'Save this draft to return to it in this browser, or exit now. Saved answers remain; pending unsaved changes may be lost.'}
                        </p>
                        {error && <Notice error={error} />}
                        <DialogActions>
                            <button
                                className={primary}
                                disabled={busy}
                                onClick={async () => {
                                    draft.cancelNavigation(true);
                                    setBusy(true);
                                    setError(null);
                                    try {
                                        if (dialog === 'reset') {
                                            await persist([], '');
                                            setAnswers([]);
                                            setNote('');
                                            goTo(0, false);
                                            setDialog(null);
                                        } else {
                                            await persist();
                                            bypassGuard.current = true;
                                            navigate('/dashboard');
                                        }
                                    } catch (reason) {
                                        setError(asError(reason));
                                    } finally {
                                        setBusy(false);
                                    }
                                }}
                            >
                                {busy
                                    ? 'Saving…'
                                    : dialog === 'reset'
                                      ? 'Clear draft answers'
                                      : 'Save draft and exit'}
                            </button>
                            {dialog === 'exit' && (
                                <button
                                    className={secondary}
                                    onClick={() => {
                                        draft.cancelNavigation(true);
                                        bypassGuard.current = true;
                                        navigate('/dashboard');
                                    }}
                                >
                                    Exit now
                                </button>
                            )}
                            <button
                                className={quiet}
                                onClick={() => setDialog(null)}
                            >
                                Keep answering
                            </button>
                        </DialogActions>
                    </Dialog>
                )
            )}
            {navigationGuard}
            {blocker.state === 'blocked' && (
                <Dialog
                    title="Save your check-in draft before leaving?"
                    compact
                    onClose={() => {
                        if (busy) return;
                        setError(null);
                        blocker.reset?.();
                    }}
                >
                    <p className="text-sm leading-relaxed">
                        You have unsaved changes in this check-in draft. Save
                        them before leaving so you can pick up here later, or
                        leave without saving.
                    </p>
                    {error && <Notice error={error} />}
                    <DialogActions>
                        <button
                            type="button"
                            className={primary}
                            disabled={busy}
                            onClick={async () => {
                                draft.cancelNavigation(true);
                                setBusy(true);
                                setError(null);
                                try {
                                    await persist();
                                    bypassGuard.current = true;
                                    blocker.proceed?.();
                                } catch (reason) {
                                    setError(asError(reason));
                                } finally {
                                    setBusy(false);
                                }
                            }}
                        >
                            {busy ? 'Saving…' : 'Save draft and leave'}
                        </button>
                        <button
                            type="button"
                            className={secondary}
                            disabled={busy}
                            onClick={() => {
                                draft.cancelNavigation(true);
                                setError(null);
                                bypassGuard.current = true;
                                blocker.proceed?.();
                            }}
                        >
                            Leave without saving
                        </button>
                        <button
                            type="button"
                            className={quiet}
                            disabled={busy}
                            onClick={() => {
                                setError(null);
                                blocker.reset?.();
                            }}
                        >
                            Keep answering
                        </button>
                    </DialogActions>
                </Dialog>
            )}
            {editLockedDialog}
        </div>
    );
}
