import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router';
import { History, LogIn } from 'lucide-react';
import type { ApiError, Reflection } from '../../../shared/contracts';
import { daysBetween, groupEntriesByWeek } from '../../../shared/dates';
import { asError, useServices } from '../app/Services';
import {
    IDLE_NAVIGATION_BLOCKER,
    isPreviewLeaveLoss,
    NavigationGuard,
    type NavigationBlockerState,
} from '../app/navigationGuard';
import { ApiFailure } from '../integrations/contracts';
import { clearGuestDraft, saveGuestDraft } from '../lib/draft';
import { invalidateDewBalance, publishDewBalance } from '../lib/dew';
import {
    Dialog,
    DialogActions,
    entryDateLabel,
    Header,
    Loading,
    localToday,
    Notice,
    Portrait,
    primary,
    quiet,
    secondary,
    secondaryOnArt,
    SeatedMimu,
    weekLabel,
} from '../components/ui/primitives';
import {
    AnswersPanel,
    ComparePanel,
    ExportPanel,
    ResultDetails,
    weeklyCodeLabel,
} from './DashboardPanels';
import { ClearingNotice, ReflectionOverview } from './ReflectionOverview';
import { ReflectionTrends, entryProvenance } from './ReflectionTrends';
import trees from '../assets/images/home/distant-trees.webp';
import clearing from '../assets/images/home/clearing-base-wide.webp';
import { resultRig } from '../../../shared/presentation';
import { DEW } from '../../../shared/rewards';
import { RecapDialog, RecapNotice } from '../components/badges/Recap';
import { RewardNotice } from '../components/badges/RewardNotice';
import { ReminderNotice } from '../components/reminder/ReminderNotice';
import { lastWeekRecap } from '../lib/recap';
import { localClock } from '../lib/reminder';
import { DEFAULT_REMINDER_TIME, reminderDue } from '../../../shared/reminder';
import {
    rewardBetween,
    snapshotOf,
    type Reward,
    type RewardSnapshot,
} from '../lib/rewards';

type Panel =
    | 'answers'
    | 'trends'
    | 'compare'
    | 'export'
    | 'history'
    | 'delete'
    | 'details'
    | 'login'
    | 'collision'
    | 'rollover'
    | null;

const WELCOME_BACK_DISMISS_PREFIX = 'miru-welcome-back-dismissed:';
const RECAP_DONE_PREFIX = 'miru-recap-done:';
const REMINDER_DISMISS_PREFIX = 'miru-reminder-dismissed:';

/** Reads the day the check-in nudge was put off with Not today or ×. */
function readReminderDismissedDay(accountKey: string): string | null {
    try {
        return localStorage.getItem(REMINDER_DISMISS_PREFIX + accountKey);
    } catch {
        return null;
    }
}

function saveReminderDismissedDay(accountKey: string, day: string): void {
    try {
        localStorage.setItem(REMINDER_DISMISS_PREFIX + accountKey, day);
    } catch {
        // The nudge may come back on the next visit; nothing else breaks.
    }
}

/** Reads the week whose recap notice was opened or put off for later. */
function readRecapDoneWeek(accountKey: string): string | null {
    try {
        return localStorage.getItem(RECAP_DONE_PREFIX + accountKey);
    } catch {
        return null;
    }
}

function saveRecapDoneWeek(accountKey: string, weekStart: string): void {
    try {
        localStorage.setItem(RECAP_DONE_PREFIX + accountKey, weekStart);
    } catch {
        // The notice may come back on the next visit; nothing else breaks.
    }
}

function readWelcomeBackDismissedDay(accountKey: string): string | null {
    try {
        return localStorage.getItem(WELCOME_BACK_DISMISS_PREFIX + accountKey);
    } catch {
        return null;
    }
}

function saveWelcomeBackDismissedDay(accountKey: string, day: string): void {
    try {
        localStorage.setItem(WELCOME_BACK_DISMISS_PREFIX + accountKey, day);
    } catch {
        // localStorage unavailable.
    }
}

export function DashboardPage() {
    const {
        api,
        account,
        authUser,
        accountError,
        refreshAccount,
        signedIn,
        isDemo,
    } = useServices();
    const historyCursor = useRef<string | null>(null);
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const sessionId = params.get('session'),
        previewId = params.get('preview');
    const isPreview = !!(sessionId && previewId);
    const [storedItems, setItems] = useState<Reflection[]>([]);
    const items = signedIn ? storedItems : [];
    const [cursor, setCursor] = useState<string | null>(null);
    const [panel, setPanel] = useState<Panel>(null);
    const [loginReason, setLoginReason] = useState('history');
    const [historyLoading, setHistoryLoading] = useState(signedIn);
    const [earlierLoading, setEarlierLoading] = useState(false);
    const [actionBusy, setActionBusy] = useState(false);
    const [historyError, setHistoryError] = useState<Error | null>(null);
    const [loadError, setLoadError] = useState<Error | null>(null);
    const [actionError, setActionError] = useState<Error | null>(null);
    const [collision, setCollision] = useState<Reflection | null>(null);
    const [rollover, setRollover] = useState<NonNullable<
        ApiError['midnightRollover']
    > | null>(null);
    const [reward, setReward] = useState<Reward | null>(null);
    const [blocker, setBlocker] = useState<NavigationBlockerState>(
        IDLE_NAVIGATION_BLOCKER,
    );
    const bypassGuard = useRef(false);
    useEffect(() => {
        bypassGuard.current = false;
    }, [sessionId, previewId]);
    const rewardsBefore = useRef<Promise<RewardSnapshot | null> | null>(null);
    /** Reads Dew and badges; null when either is unavailable. */
    async function readRewards() {
        try {
            const [wallet, badges] = await Promise.all([
                api.getWallet(),
                api.getBadges(),
            ]);
            return { wallet, badges };
        } catch {
            return null;
        }
    }
    useEffect(() => {
        // Remember what the account held before saving this preview, so the
        // notice after saving shows only what the save earned.
        rewardsBefore.current =
            signedIn && sessionId && previewId
                ? readRewards().then(
                      (held) => held && snapshotOf(held.wallet, held.badges),
                  )
                : null;
    }, [api, signedIn, sessionId, previewId]);
    const welcomeBackKey = authUser?.id || (account?.demo ? 'demo' : 'account');
    const [welcomeBackDismissedDay, setWelcomeBackDismissedDay] = useState<
        string | null
    >(() => readWelcomeBackDismissedDay(welcomeBackKey));
    const [recapDoneWeek, setRecapDoneWeek] = useState<string | null>(() =>
        readRecapDoneWeek(welcomeBackKey),
    );
    const [recapOpen, setRecapOpen] = useState(false);
    const [reminderDismissedDay, setReminderDismissedDay] = useState<
        string | null
    >(() => readReminderDismissedDay(welcomeBackKey));
    useEffect(() => {
        setWelcomeBackDismissedDay(readWelcomeBackDismissedDay(welcomeBackKey));
        setRecapDoneWeek(readRecapDoneWeek(welcomeBackKey));
        setReminderDismissedDay(readReminderDismissedDay(welcomeBackKey));
    }, [welcomeBackKey]);
    const reminderZone = account?.preferences.timeZone;
    const [clock, setClock] = useState(() => localClock(reminderZone));
    useEffect(() => {
        setClock(localClock(reminderZone));
        const timer = window.setInterval(
            () => setClock(localClock(reminderZone)),
            60_000,
        );
        return () => window.clearInterval(timer);
    }, [reminderZone]);
    const saveKey = useRef(crypto.randomUUID()),
        replaceKey = useRef(crypto.randomUUID()),
        rolloverKey = useRef(crypto.randomUUID());
    const accessEpoch = useRef(0);
    useEffect(() => {
        accessEpoch.current++;
        return () => {
            accessEpoch.current++;
        };
    }, [signedIn]);
    useEffect(() => {
        saveKey.current = crypto.randomUUID();
    }, [previewId]);
    async function fetchHistoryPage(limit: number, after?: string) {
        const page = await api.listHistory({
            limit,
            cursor: after ?? undefined,
        });
        historyCursor.current = page.nextCursor;
        return page.items;
    }
    useEffect(() => {
        if (!signedIn) {
            setItems([]);
            setCursor(null);
            setPanel(null);
            setHistoryError(null);
            setActionError(null);
            setCollision(null);
            setHistoryLoading(false);
            setEarlierLoading(false);
            setActionBusy(false);
            return;
        }
        (async () => {
            const epoch = accessEpoch.current;
            setHistoryLoading(true);
            setHistoryError(null);
            try {
                const page = await fetchHistoryPage(12);
                if (epoch !== accessEpoch.current) return;
                setItems(page);
                setCursor(historyCursor.current);
            } catch (reason) {
                if (epoch === accessEpoch.current)
                    setHistoryError(asError(reason));
            } finally {
                if (epoch === accessEpoch.current) setHistoryLoading(false);
            }
        })();
    }, [signedIn, account?.signedIn]);
    const selectedId =
        signedIn && !isPreview ? params.get('id') || items[0]?.id : null;
    const [selectedReflection, setSelectedReflection] =
        useState<Reflection | null>(null);
    const [previewReflection, setPreviewReflection] =
        useState<Reflection | null>(null);
    async function loadSelectedReflection() {
        if (!signedIn || !selectedId) {
            setSelectedReflection(null);
            return;
        }
        const epoch = accessEpoch.current;
        setLoadError(null);
        try {
            const reflection = await api.getReflection(selectedId);
            if (epoch !== accessEpoch.current) return;
            setSelectedReflection(reflection);
        } catch (reason) {
            if (epoch === accessEpoch.current) setLoadError(asError(reason));
        }
    }
    useEffect(() => {
        void loadSelectedReflection();
    }, [signedIn, selectedId]);
    async function loadPreviewReflection() {
        if (!isPreview || !sessionId || !previewId) {
            setPreviewReflection(null);
            return;
        }
        setLoadError(null);
        try {
            const { reflection } = await api.getPreview(sessionId, previewId);
            setPreviewReflection(reflection);
        } catch (reason) {
            setLoadError(asError(reason));
        }
    }
    useEffect(() => {
        void loadPreviewReflection();
    }, [isPreview, sessionId, previewId, api]);
    const findingClearing =
        signedIn &&
        !isPreview &&
        !loadError &&
        (selectedId ? selectedReflection === null : historyLoading);
    const record =
        !signedIn && !isPreview && !previewReflection
            ? null
            : isPreview
              ? previewReflection
              : selectedReflection;
    const loginUrl =
        '/login?returnTo=' +
        encodeURIComponent(
            '/dashboard' + (params.size ? '?' + params.toString() : ''),
        );
    function open(value: Exclude<Panel, null>) {
        if (
            !signedIn &&
            ['history', 'trends', 'compare', 'delete', 'collision'].includes(
                value,
            )
        ) {
            setLoginReason(value);
            setPanel('login');
            return;
        }
        setPanel(value);
    }
    async function earlier() {
        if (!signedIn || !cursor) return;
        const epoch = accessEpoch.current;
        setEarlierLoading(true);
        setActionError(null);
        try {
            const page = await fetchHistoryPage(12, cursor);
            if (epoch !== accessEpoch.current) return;
            setItems((old) => [
                ...old,
                ...page.filter((item) => !old.some((o) => o.id === item.id)),
            ]);
            setCursor(historyCursor.current);
        } catch (reason) {
            if (epoch === accessEpoch.current) setActionError(asError(reason));
        } finally {
            if (epoch === accessEpoch.current) setEarlierLoading(false);
        }
    }
    async function findEntry(entryDate: string): Promise<Reflection | null> {
        const existing = items.find((item) => item.entryDate === entryDate);
        if (existing) return existing;
        let page = await api.listHistory({ limit: 50 });
        while (true) {
            const match = page.items.find(
                (item) => item.entryDate === entryDate,
            );
            if (match) return match;
            if (!page.nextCursor || !page.items.length) return null;
            page = await api.listHistory({
                cursor: page.nextCursor,
                limit: 50,
            });
        }
    }
    async function save(options?: {
        replaceSample?: {
            id: string;
            expectedRevision: number;
        };
        rolloverAction?: 'save-for-today' | 'update-today';
        expectedTargetRevision?: number;
        skipNavigate?: boolean;
    }): Promise<
        | { status: 'saved'; savedId: string }
        | { status: 'conflict' }
        | { status: 'login' }
        | { status: 'error' }
        | { status: 'noop' }
    > {
        if (!sessionId || !previewId) return { status: 'noop' };
        if (!signedIn) {
            // Preserve the guest draft across the OAuth redirect so the user
            // returns to their unsaved result and can press Save again.
            try {
                const answers = await api.getPreviewAnswers(
                    sessionId,
                    previewId,
                );
                const reflection = previewReflection;
                if (reflection) {
                    saveGuestDraft({
                        sessionId,
                        previewId,
                        entryDate: reflection.entryDate,
                        releaseVersion: reflection.result.releaseId,
                        answers: answers.answers.map(
                            ({ questionId, choiceId }) => ({
                                questionId,
                                choiceId,
                            }),
                        ),
                        note: answers.note,
                        result: reflection.result,
                    });
                }
            } catch {
                // Best-effort draft preservation; the result page can still be
                // rebuilt from the session after sign-in.
            }
            bypassGuard.current = true;
            navigate(loginUrl);
            return { status: 'login' };
        }
        const epoch = accessEpoch.current;
        setActionBusy(true);
        setActionError(null);
        try {
            const reflection = record;
            if (!reflection) throw new Error('No result to save.');
            const key = options?.rolloverAction
                ? rolloverKey.current
                : options?.replaceSample
                  ? replaceKey.current
                  : saveKey.current;
            const before = await rewardsBefore.current;
            const saved = await api.save(sessionId, previewId, key, options);
            if (epoch !== accessEpoch.current) return { status: 'noop' };
            clearGuestDraft();
            setPanel(null);
            setCollision(null);
            setRollover(null);
            if (!options?.skipNavigate) {
                bypassGuard.current = true;
                setParams({ id: saved.id }, { replace: !isDemo });
                await fetchAndSetHistory();
            }
            const after = before ? await readRewards() : null;
            if (after && epoch === accessEpoch.current) {
                publishDewBalance(after.wallet.balance);
                if (before && !options?.skipNavigate)
                    setReward(
                        rewardBetween(before, after.wallet, after.badges),
                    );
            } else if (epoch === accessEpoch.current) {
                invalidateDewBalance();
            }
            return { status: 'saved', savedId: saved.id };
        } catch (reason) {
            if (epoch !== accessEpoch.current) return { status: 'noop' };
            if (
                reason instanceof ApiFailure &&
                reason.detail.code === 'CONFLICT' &&
                reason.detail.midnightRollover
            ) {
                setRollover(reason.detail.midnightRollover);
                rolloverKey.current = crypto.randomUUID();
                setPanel('rollover');
                return { status: 'conflict' };
            }
            if (
                reason instanceof ApiFailure &&
                reason.detail.code === 'CONFLICT' &&
                !reason.detail.midnightRollover &&
                record
            ) {
                try {
                    const other = await findEntry(record.entryDate);
                    if (epoch !== accessEpoch.current)
                        return { status: 'noop' };
                    if (other) {
                        setCollision(other);
                        replaceKey.current = crypto.randomUUID();
                        setPanel('collision');
                        return { status: 'conflict' };
                    }
                } catch (lookupError) {
                    if (epoch === accessEpoch.current)
                        setActionError(asError(lookupError));
                    return { status: 'error' };
                }
            }
            setActionError(asError(reason));
            return { status: 'error' };
        } finally {
            if (epoch === accessEpoch.current) setActionBusy(false);
        }
    }
    async function fetchAndSetHistory() {
        const epoch = accessEpoch.current;
        setHistoryLoading(true);
        setHistoryError(null);
        try {
            const page = await fetchHistoryPage(12);
            if (epoch !== accessEpoch.current) return;
            setItems(page);
            setCursor(historyCursor.current);
        } catch (reason) {
            if (epoch === accessEpoch.current) setHistoryError(asError(reason));
        } finally {
            if (epoch === accessEpoch.current) setHistoryLoading(false);
        }
    }
    const loginPrompt = (reason: string) => (
        <section className="py-3">
            <LogIn className="mb-4 size-6" aria-hidden="true" />
            <h2 className="font-display text-2xl">
                Log in to{' '}
                {reason === 'history'
                    ? 'see your history'
                    : reason === 'trends'
                      ? 'follow your check-ins over time'
                      : 'compare your check-ins'}
                .
            </h2>
            <p className="mt-3 text-sm leading-relaxed">
                {isDemo
                    ? 'Your current result is available as a guest. A test account lets you save check-ins and try the full dashboard with sample history.'
                    : 'Your current result is available as a guest. Log in with Google to save your check-ins and view history, trends, and comparisons.'}
            </p>
            <div
                className={panel === 'login' ? 'mt-5 flex justify-end' : 'mt-5'}
            >
                <Link className={primary} to={loginUrl}>
                    Log in to continue
                </Link>
            </div>
        </section>
    );
    const todayStr = localToday(account?.preferences.timeZone);
    const weekStartsOn = account?.preferences.weekStartsOn ?? 1;
    const weekGroups = groupEntriesByWeek(items, weekStartsOn);
    const latestSaved = items[0];
    const welcomeBackDismissed = welcomeBackDismissedDay === todayStr;
    const showWelcomeBack =
        signedIn &&
        !isPreview &&
        !welcomeBackDismissed &&
        Boolean(latestSaved) &&
        daysBetween(latestSaved.entryDate, todayStr) > 7;
    function dismissWelcomeBack() {
        saveWelcomeBackDismissedDay(welcomeBackKey, todayStr);
        setWelcomeBackDismissedDay(todayStr);
    }
    const recapWeek =
        signedIn && !isPreview
            ? lastWeekRecap(items, todayStr, weekStartsOn)
            : null;
    const showRecap = Boolean(
        recapWeek && recapDoneWeek !== recapWeek.weekStart,
    );
    const showReminder =
        signedIn &&
        !isPreview &&
        reminderDismissedDay !== todayStr &&
        reminderDue({
            enabled: account?.preferences.reminderEnabled ?? false,
            time: account?.preferences.reminderTime ?? DEFAULT_REMINDER_TIME,
            clock,
            checkedInToday: items.some(
                (item) => !item.sample && item.entryDate === todayStr,
            ),
        });
    function dismissReminder() {
        saveReminderDismissedDay(welcomeBackKey, todayStr);
        setReminderDismissedDay(todayStr);
    }
    function markRecapDone() {
        if (!recapWeek) return;
        saveRecapDoneWeek(welcomeBackKey, recapWeek.weekStart);
        setRecapDoneWeek(recapWeek.weekStart);
    }
    function finishRecapNotice(open: boolean) {
        if (!recapWeek) return;
        if (!open) markRecapDone();
        setRecapOpen(open);
    }
    const historyContent = (
        <>
            <h2 className="font-display text-2xl">Saved check-ins</h2>
            {historyLoading ? (
                <Loading message="Loading check-ins…" shape="list" />
            ) : historyError ? (
                <Notice error={historyError} onRetry={fetchAndSetHistory} />
            ) : (
                <>
                    <div className="mt-4 grid gap-4">
                        {weekGroups.map((group) => (
                            <section
                                key={group.weekStart}
                                aria-label={`Week of ${weekLabel(group.weekStart, group.weekEnd)}`}
                            >
                                <h3
                                    data-week-group-header
                                    className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-chrome-muted"
                                >
                                    {weekLabel(group.weekStart, group.weekEnd)}
                                </h3>
                                <ol className="grid gap-2">
                                    {group.items.map((item) => (
                                        <li key={item.id}>
                                            <button
                                                className={`w-full cursor-pointer rounded border px-3 py-3 text-left hover:border-mint ${!isPreview && item.id === selectedId ? 'border-mint bg-chrome-selected text-cream' : 'border-chrome-edge'}`}
                                                aria-label={`${entryDateLabel(item.entryDate)} | ${item.result.name} | ${entryProvenance(item)}`}
                                                onClick={() => {
                                                    setParams({ id: item.id });
                                                    setPanel(null);
                                                    setLoadError(null);
                                                    setActionError(null);
                                                }}
                                            >
                                                <span className="flex items-center gap-2">
                                                    <Portrait
                                                        rig={resultRig(
                                                            item.result,
                                                        )}
                                                        outfit={item.outfit}
                                                        className="h-14 w-12 shrink-0"
                                                    />
                                                    <span className="min-w-0">
                                                        <span className="block text-xs">
                                                            {entryDateLabel(
                                                                item.entryDate,
                                                            )}
                                                        </span>
                                                        <span className="mt-1 block text-sm font-medium">
                                                            {item.result.name}
                                                        </span>
                                                        <span className="mt-1 block text-xs text-chrome-muted">
                                                            {weeklyCodeLabel(
                                                                item.result,
                                                            )}
                                                        </span>
                                                    </span>
                                                </span>
                                                <span className="mt-2 block text-xs">
                                                    {entryProvenance(item)}
                                                </span>
                                            </button>
                                        </li>
                                    ))}
                                </ol>
                            </section>
                        ))}
                    </div>
                    {!items.length && (
                        <p className="py-5 text-sm leading-relaxed">
                            No saved check-ins yet. Your entries will gather
                            here when you choose to save them.
                        </p>
                    )}
                    {cursor && (
                        <button
                            className={quiet + ' mt-3 w-full'}
                            disabled={earlierLoading}
                            onClick={() => void earlier()}
                        >
                            {earlierLoading
                                ? 'Loading…'
                                : 'Load earlier entries'}
                        </button>
                    )}
                </>
            )}
        </>
    );
    const headings: Record<Exclude<Panel, null>, string> = {
        answers: 'Your answers',
        trends: 'Reflection trends',
        compare: 'Compare two entries',
        export: 'Export this check-in',
        history: 'Saved check-ins',
        delete: 'Delete this entry?',
        details: record?.sample ? 'About this example' : 'About this result',
        login: 'Your check-ins, saved',
        collision: collision?.sample
            ? 'Replace this sample entry?'
            : 'Today already has an entry',
        rollover: rollover?.existingEntry
            ? 'Today already has a saved entry'
            : 'Save this draft for today?',
    };
    const hasUnsavedPreview = Boolean(
        isPreview && sessionId && previewId && record && !loadError,
    );
    async function saveAndContinueFromBlocker() {
        if (!signedIn) {
            blocker.reset?.();
            await save();
            return;
        }
        const target = blocker.location;
        const isBareDashboard =
            target?.pathname === '/dashboard' && !target.search;
        const outcome = await save({ skipNavigate: true });
        if (outcome.status === 'saved') {
            bypassGuard.current = true;
            if (isBareDashboard) {
                blocker.reset?.();
                setParams({ id: outcome.savedId }, { replace: !isDemo });
                void fetchAndSetHistory();
            } else {
                blocker.proceed?.();
            }
        } else if (outcome.status === 'conflict') {
            blocker.reset?.();
        }
    }
    return (
        <div
            data-dashboard-frame
            className="theme-art fixed inset-0 flex h-dvh flex-col overflow-hidden bg-forest"
        >
            <NavigationGuard
                warnBeforeUnload={hasUnsavedPreview}
                shouldBlock={(nextLocation) => {
                    if (
                        bypassGuard.current ||
                        !hasUnsavedPreview ||
                        !sessionId ||
                        !previewId
                    )
                        return false;
                    return isPreviewLeaveLoss(
                        nextLocation,
                        sessionId,
                        previewId,
                    );
                }}
                onStateChange={setBlocker}
            />
            <img
                src={trees}
                width={1671}
                height={941}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 [image-rendering:pixelated]"
            />
            <img
                data-camp-background
                src={clearing}
                width={2112}
                height={745}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-bottom opacity-80 [image-rendering:pixelated]"
            />
            <Header
                actions={
                    <button
                        className={
                            quiet + ' size-11 px-0 hover:text-mint lg:hidden'
                        }
                        aria-label="Saved check-ins"
                        title="Saved check-ins"
                        onClick={() => open('history')}
                    >
                        <History className="size-4" aria-hidden="true" />
                    </button>
                }
            />
            <div className="relative flex min-h-0 flex-1">
                <aside
                    aria-label="Reflection history"
                    className="hidden w-[240px] shrink-0 overflow-y-auto border-r border-chrome-border bg-chrome-sidebar/90 px-4 py-6 lg:block theme-chrome"
                >
                    {signedIn ? historyContent : loginPrompt('history')}
                </aside>
                <main
                    id="main"
                    tabIndex={-1}
                    className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-3 py-3 sm:px-6 lg:px-8 [@media(max-height:520px)]:py-2"
                >
                    {accountError ? (
                        <div className="m-auto max-w-md">
                            <Notice
                                error={accountError}
                                onRetry={() => void refreshAccount()}
                            />
                        </div>
                    ) : loadError ? (
                        <div className="m-auto max-w-md">
                            <Notice
                                error={loadError}
                                onRetry={() =>
                                    void (isPreview
                                        ? loadPreviewReflection()
                                        : loadSelectedReflection())
                                }
                            />
                            <p className="mt-3 text-sm">
                                If an older saved link has changed, open your
                                history to choose an entry.
                            </p>
                            <button
                                className={secondary + ' mt-4'}
                                onClick={() => {
                                    setLoadError(null);
                                    setParams({});
                                }}
                            >
                                Open my history
                            </button>
                        </div>
                    ) : findingClearing ? (
                        <Loading
                            message="Finding your clearing…"
                            shape="clearing"
                        />
                    ) : record ? (
                        <ReflectionOverview
                            record={record}
                            preview={isPreview}
                            signedIn={signedIn}
                            sessionId={sessionId}
                            busy={actionBusy}
                            buildChanged={params.get('buildChanged') === '1'}
                            canUpdate={
                                !isPreview && record.entryDate === todayStr
                            }
                            notice={
                                reward ? (
                                    <RewardNotice
                                        reward={reward}
                                        onClose={() => setReward(null)}
                                    />
                                ) : showWelcomeBack ? (
                                    <div
                                        data-welcome-back
                                        role="status"
                                        className="miru-toast pointer-events-auto w-full max-w-[340px] rounded border border-chrome-edge bg-chrome-notice px-3.5 py-3 text-xs text-cream shadow-[0_6px_20px_rgba(4,30,32,0.35)]"
                                    >
                                        <div className="flex items-start gap-3">
                                            <p className="min-w-0 flex-1 leading-relaxed">
                                                Welcome back. It has been a
                                                little while since your last
                                                check-in. You can pick up
                                                whenever you feel ready, with no
                                                catch-up needed. Your next
                                                check-in brings a {DEW.welcome}{' '}
                                                Dew welcome gift.
                                            </p>
                                            <button
                                                type="button"
                                                aria-label="Dismiss"
                                                className="-mr-1 -mt-1 rounded px-1.5 text-base leading-none text-cream/70 hover:text-cream"
                                                onClick={dismissWelcomeBack}
                                            >
                                                ×
                                            </button>
                                        </div>
                                    </div>
                                ) : showRecap ? (
                                    <RecapNotice
                                        onOpen={() => finishRecapNotice(true)}
                                        onLater={() => finishRecapNotice(false)}
                                    />
                                ) : showReminder ? (
                                    <ReminderNotice
                                        onDismiss={dismissReminder}
                                    />
                                ) : null
                            }
                            save={async () => {
                                await save();
                            }}
                            open={open}
                        />
                    ) : (
                        <div className="relative mx-auto flex min-h-0 w-full max-w-[1130px] flex-1 flex-col">
                            <ClearingNotice>
                                {showReminder ? (
                                    <ReminderNotice
                                        onDismiss={dismissReminder}
                                    />
                                ) : null}
                            </ClearingNotice>
                            <div className="m-auto grid max-w-lg justify-items-center text-center">
                                <SeatedMimu className="h-[min(24dvh,180px)] w-40" />
                                <h1 className="font-display text-3xl">
                                    {signedIn
                                        ? 'Room for your next check-in.'
                                        : params.has('id')
                                          ? 'Log in to open your saved check-in.'
                                          : 'A little space for today.'}
                                </h1>
                                <p className="mt-3 text-sm leading-relaxed">
                                    {signedIn
                                        ? 'Start a check-in to add an entry to your clearing.'
                                        : 'Answer the check-in to meet today’s Mimu. You can see your result before logging in.'}
                                </p>
                                <div className="mt-4 flex flex-wrap justify-center gap-3">
                                    <Link className={primary} to="/checkin">
                                        Start my check-in
                                    </Link>
                                    {!signedIn && (
                                        <Link
                                            className={secondaryOnArt}
                                            to={loginUrl}
                                        >
                                            {isDemo
                                                ? 'Log in to a test account'
                                                : 'Log in with Google'}
                                        </Link>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </main>
            </div>
            {recapOpen && recapWeek && (
                <RecapDialog
                    week={recapWeek}
                    items={items}
                    onOpened={markRecapDone}
                    onClose={() => setRecapOpen(false)}
                />
            )}
            {actionError && !panel && (
                <Dialog
                    title="This action could not finish"
                    onClose={() => setActionError(null)}
                >
                    <Notice error={actionError} />
                </Dialog>
            )}
            {panel && (
                <Dialog
                    title={headings[panel]}
                    onClose={() => {
                        setPanel(null);
                        setActionError(null);
                    }}
                >
                    {actionError && panel !== 'delete' && (
                        <Notice error={actionError} />
                    )}
                    {panel === 'login' ? (
                        loginPrompt(loginReason)
                    ) : panel === 'history' ? (
                        signedIn ? (
                            <div className="rounded bg-forest p-4 text-cream">
                                {historyContent}
                            </div>
                        ) : (
                            loginPrompt('history')
                        )
                    ) : panel === 'collision' && signedIn && collision ? (
                        <>
                            <p className="text-sm leading-relaxed">
                                {entryDateLabel(collision.entryDate)} already
                                has{' '}
                                {collision.sample
                                    ? 'a sample entry'
                                    : 'your saved check-in'}
                                . Your current preview is still available.
                            </p>
                            {collision.sample && (
                                <p className="mt-3 text-sm">
                                    Replace the sample with your reviewed
                                    answers and current profile? This will
                                    become your own saved check-in.
                                </p>
                            )}
                            <DialogActions>
                                {collision.sample ? (
                                    <button
                                        className={primary}
                                        disabled={actionBusy}
                                        onClick={() =>
                                            void save({
                                                replaceSample: {
                                                    id: collision.id,
                                                    expectedRevision:
                                                        collision.revision,
                                                },
                                            })
                                        }
                                    >
                                        {actionBusy
                                            ? 'Saving…'
                                            : 'Replace sample with my check-in'}
                                    </button>
                                ) : (
                                    <Link
                                        className={primary}
                                        to={`/checkin?retake=${encodeURIComponent(collision.id)}`}
                                        onClick={() => {
                                            bypassGuard.current = true;
                                        }}
                                    >
                                        Update today&apos;s entry
                                    </Link>
                                )}
                                <button
                                    className={quiet}
                                    onClick={() => setPanel(null)}
                                >
                                    Keep reviewing my preview
                                </button>
                            </DialogActions>
                        </>
                    ) : panel === 'rollover' && signedIn && rollover ? (
                        <>
                            <p className="text-sm leading-relaxed">
                                {rollover.existingEntry
                                    ? `It is now ${entryDateLabel(rollover.targetDate)}, which already has a saved entry. Choose whether to update today's entry with these answers or discard this draft. Nothing is overwritten unless you choose to update.`
                                    : `It is now ${entryDateLabel(rollover.targetDate)}. Would you like to save this draft as today's entry or discard it?`}
                            </p>
                            <DialogActions>
                                {rollover.existingEntry ? (
                                    <button
                                        type="button"
                                        className={primary}
                                        disabled={actionBusy}
                                        onClick={() =>
                                            void save({
                                                rolloverAction: 'update-today',
                                                expectedTargetRevision:
                                                    rollover.existingEntry!
                                                        .revision,
                                            })
                                        }
                                    >
                                        {actionBusy
                                            ? 'Saving…'
                                            : "Update today's entry"}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        className={primary}
                                        disabled={actionBusy}
                                        onClick={() =>
                                            void save({
                                                rolloverAction:
                                                    'save-for-today',
                                            })
                                        }
                                    >
                                        {actionBusy
                                            ? 'Saving…'
                                            : 'Save for today'}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className={secondary}
                                    disabled={actionBusy}
                                    onClick={() => {
                                        bypassGuard.current = true;
                                        clearGuestDraft();
                                        setRollover(null);
                                        setPanel(null);
                                        setParams({}, { replace: true });
                                    }}
                                >
                                    Discard draft
                                </button>
                            </DialogActions>
                        </>
                    ) : record && panel === 'answers' ? (
                        <AnswersPanel
                            record={record}
                            recordId={isPreview ? previewId! : record.id}
                            load={() =>
                                isPreview
                                    ? api.getPreviewAnswers(
                                          sessionId!,
                                          previewId!,
                                      )
                                    : api.getAnswers(record.id)
                            }
                        />
                    ) : record && panel === 'details' ? (
                        <ResultDetails record={record} />
                    ) : record && panel === 'export' ? (
                        <ExportPanel
                            record={record}
                            preview={
                                isPreview
                                    ? {
                                          sessionId: sessionId!,
                                          previewId: previewId!,
                                      }
                                    : undefined
                            }
                        />
                    ) : record && panel === 'trends' && signedIn ? (
                        <ReflectionTrends
                            items={items}
                            current={record}
                            hasEarlier={!!cursor}
                            loadEarlier={earlier}
                            busy={earlierLoading}
                        />
                    ) : record && panel === 'compare' && signedIn ? (
                        <ComparePanel
                            current={record}
                            items={items}
                            hasEarlier={!!cursor}
                            loadEarlier={earlier}
                            busy={earlierLoading}
                        />
                    ) : record && panel === 'delete' && signedIn ? (
                        <>
                            <p className="text-sm leading-relaxed">
                                Delete{' '}
                                {record.sample
                                    ? 'this sample entry'
                                    : 'your saved check-in'}{' '}
                                for {entryDateLabel(record.entryDate)}? This
                                cannot be undone.
                            </p>
                            {record.sample && (
                                <p className="mt-3 text-sm">
                                    It will stay deleted when you log in again.
                                </p>
                            )}
                            {actionError && <Notice error={actionError} />}
                            <DialogActions>
                                <button
                                    className={primary}
                                    disabled={actionBusy}
                                    onClick={async () => {
                                        const epoch = accessEpoch.current;
                                        setActionBusy(true);
                                        setActionError(null);
                                        try {
                                            await api.removeReflection(
                                                record.id,
                                                record.revision,
                                            );
                                            if (epoch !== accessEpoch.current)
                                                return;
                                            setPanel(null);
                                            setParams({});
                                            await fetchAndSetHistory();
                                        } catch (reason) {
                                            if (epoch === accessEpoch.current)
                                                setActionError(asError(reason));
                                        } finally {
                                            if (epoch === accessEpoch.current)
                                                setActionBusy(false);
                                        }
                                    }}
                                >
                                    {actionBusy
                                        ? 'Deleting…'
                                        : 'Delete this entry'}
                                </button>
                                <button
                                    className={secondary}
                                    onClick={() => setPanel(null)}
                                >
                                    Keep this entry
                                </button>
                            </DialogActions>
                        </>
                    ) : null}
                </Dialog>
            )}
            {blocker.state === 'blocked' && (
                <Dialog
                    title="Save your check-in before leaving?"
                    compact
                    onClose={() => {
                        if (actionBusy) return;
                        setActionError(null);
                        blocker.reset?.();
                    }}
                >
                    <p className="text-sm leading-relaxed">
                        {signedIn
                            ? 'This check-in has not been saved yet. Save it to your clearing before you leave, or leave without saving.'
                            : 'This check-in preview has not been saved yet. Log in to save it to your clearing, or leave without saving.'}
                    </p>
                    {actionError && <Notice error={actionError} />}
                    <DialogActions>
                        <button
                            type="button"
                            className={primary}
                            disabled={actionBusy}
                            onClick={() => void saveAndContinueFromBlocker()}
                        >
                            {actionBusy
                                ? 'Saving…'
                                : signedIn
                                  ? 'Save and continue'
                                  : 'Log in to save'}
                        </button>
                        <button
                            type="button"
                            className={secondary}
                            disabled={actionBusy}
                            onClick={() => {
                                setActionError(null);
                                bypassGuard.current = true;
                                blocker.proceed?.();
                            }}
                        >
                            Leave without saving
                        </button>
                        <button
                            type="button"
                            className={quiet}
                            disabled={actionBusy}
                            onClick={() => {
                                setActionError(null);
                                blocker.reset?.();
                            }}
                        >
                            Stay
                        </button>
                    </DialogActions>
                </Dialog>
            )}
        </div>
    );
}
