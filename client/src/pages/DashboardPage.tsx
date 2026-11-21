import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router';
import { History, LogIn } from 'lucide-react';
import type {
    AnswerRow,
    AnswersResponse,
    Reflection,
} from '../../../shared/contracts';
import { asError, useServices } from '../app/Services';
import { ApiFailure } from '../integrations/contracts';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import { clearGuestDraft, saveGuestDraft } from '../lib/draft';
import { buildExport } from '../lib/export';
import { mapCheckinToReflection, upsertCheckin } from '../lib/history';
import {
    Dialog,
    DialogActions,
    Header,
    Loading,
    Notice,
    Portrait,
    primary,
    quiet,
    secondary,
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
import { ReflectionOverview } from './ReflectionOverview';
import { WeeklyTrends, weekProvenance } from './WeeklyTrends';
import trees from '../assets/images/home/distant-trees.webp';
import clearing from '../assets/images/home/clearing-base-wide.webp';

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
    | null;

export function DashboardPage() {
    const { api, accountError, refreshAccount } = useServices();
    const { user, demoMode } = useSession();
    const signedIn = !!user;
    const demoCursor = useRef<string | null>(null);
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
    const [busy, setBusy] = useState(false),
        [error, setError] = useState<Error | null>(null);
    const [collision, setCollision] = useState<Reflection | null>(null);
    const saveKey = useRef(crypto.randomUUID()),
        replaceKey = useRef(crypto.randomUUID());
    const accessEpoch = useRef(0);
    useEffect(() => {
        accessEpoch.current++;
        return () => {
            accessEpoch.current++;
        };
    }, [signedIn]);
    const justLoggedOut = false;
    useEffect(() => {
        saveKey.current = crypto.randomUUID();
    }, [previewId]);
    function nextCursorFor(page: Reflection[]) {
        return demoMode
            ? demoCursor.current
            : page.length > 0
              ? page[page.length - 1]!.weekStart
              : null;
    }
    async function fetchHistoryPage(limit: number, after?: string) {
        if (demoMode) {
            const page = await api.listHistory({
                limit,
                cursor: after ?? undefined,
            });
            demoCursor.current = page.nextCursor;
            return page.items;
        }
        let query = supabase
            .from('weekly_checkins')
            .select('*')
            .eq('user_id', user!.id)
            .order('week_start', { ascending: false })
            .limit(limit);
        if (after) query = query.lt('week_start', after);
        const { data, error: supabaseError } = await query;
        if (supabaseError) throw asError(supabaseError);
        return (data || []).map(mapCheckinToReflection);
    }
    useEffect(() => {
        if (!signedIn) {
            setItems([]);
            setCursor(null);
            setPanel(null);
            setError(null);
            setCollision(null);
            setBusy(false);
            return;
        }
        (async () => {
            const epoch = accessEpoch.current;
            setBusy(true);
            setError(null);
            try {
                const page = await fetchHistoryPage(12);
                if (epoch !== accessEpoch.current) return;
                setItems(page);
                setCursor(nextCursorFor(page));
            } catch (reason) {
                if (epoch === accessEpoch.current) setError(asError(reason));
            } finally {
                if (epoch === accessEpoch.current) setBusy(false);
            }
        })();
    }, [signedIn, user]);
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
        setError(null);
        try {
            if (demoMode) {
                const reflection = await api.getReflection(selectedId);
                if (epoch !== accessEpoch.current) return;
                setSelectedReflection(reflection);
                return;
            }
            const { data, error: supabaseError } = await supabase
                .from('weekly_checkins')
                .select('*')
                .eq('id', selectedId)
                .eq('user_id', user!.id)
                .maybeSingle();
            if (epoch !== accessEpoch.current) return;
            if (supabaseError) throw asError(supabaseError);
            setSelectedReflection(data ? mapCheckinToReflection(data) : null);
        } catch (reason) {
            if (epoch === accessEpoch.current) setError(asError(reason));
        }
    }
    useEffect(() => {
        void loadSelectedReflection();
    }, [signedIn, user, selectedId]);
    useEffect(() => {
        if (!isPreview || !sessionId || !previewId) {
            setPreviewReflection(null);
            return;
        }
        (async () => {
            try {
                const { reflection } = await api.getPreview(
                    sessionId,
                    previewId,
                );
                setPreviewReflection(reflection);
            } catch (reason) {
                setError(asError(reason));
            }
        })();
    }, [isPreview, sessionId, previewId, api]);
    const record =
        justLoggedOut || (!signedIn && !isPreview && !previewReflection)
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
        setBusy(true);
        setError(null);
        try {
            const page = await fetchHistoryPage(12, cursor);
            if (epoch !== accessEpoch.current) return;
            setItems((old) => [
                ...old,
                ...page.filter((item) => !old.some((o) => o.id === item.id)),
            ]);
            setCursor(nextCursorFor(page));
        } catch (reason) {
            if (epoch === accessEpoch.current) setError(asError(reason));
        } finally {
            if (epoch === accessEpoch.current) setBusy(false);
        }
    }
    async function loadSavedAnswers(id: string): Promise<AnswersResponse> {
        const stored = await loadSavedRecord(id);
        return {
            answers: stored.answers,
            note: stored.note,
            releaseId: stored.releaseVersion,
        };
    }
    async function loadSavedRecord(id: string): Promise<{
        answers: AnswerRow[];
        note: string;
        releaseVersion: string;
    }> {
        if (demoMode) {
            const [answers, record] = await Promise.all([
                api.getAnswers(id),
                api.getReflection(id),
            ]);
            return {
                answers: answers.answers,
                note: answers.note,
                releaseVersion: record.result.releaseId,
            };
        }
        const { data, error: supabaseError } = await supabase
            .from('weekly_checkins')
            .select('answers, note, release_version')
            .eq('id', id)
            .eq('user_id', user!.id)
            .maybeSingle();
        if (supabaseError) throw asError(supabaseError);
        if (!data) throw new Error('That saved week is no longer available.');
        return {
            answers: data.answers as AnswerRow[],
            note: (data.note as string) || '',
            releaseVersion: data.release_version as string,
        };
    }
    async function findWeek(weekStart: string): Promise<Reflection | null> {
        const existing = items.find((item) => item.weekStart === weekStart);
        if (existing) return existing;
        if (demoMode) {
            let page = await api.listHistory({ limit: 50 });
            while (true) {
                const match = page.items.find(
                    (item) => item.weekStart === weekStart,
                );
                if (match) return match;
                if (!page.nextCursor || !page.items.length) return null;
                page = await api.listHistory({
                    cursor: page.nextCursor,
                    limit: 50,
                });
            }
        }
        const { data, error: supabaseError } = await supabase
            .from('weekly_checkins')
            .select('*')
            .eq('user_id', user!.id)
            .eq('week_start', weekStart)
            .maybeSingle();
        if (supabaseError) throw asError(supabaseError);
        return data ? mapCheckinToReflection(data) : null;
    }
    async function save(replaceSample?: {
        id: string;
        expectedRevision: number;
    }) {
        if (!sessionId || !previewId) return;
        if (!signedIn) {
            // Preserve the guest draft across the OAuth redirect so the user
            // returns to their unsaved result and can press Save again.
            try {
                const answers = await api.getPreviewAnswers(
                    sessionId,
                    previewId,
                );
                const reflection = selectedReflection;
                if (reflection) {
                    saveGuestDraft({
                        sessionId,
                        previewId,
                        weekStart: reflection.weekStart,
                        weekEnd: reflection.weekEnd,
                        releaseVersion: reflection.result.releaseId,
                        answers: answers.answers,
                        note: answers.note,
                        result: reflection.result,
                    });
                }
            } catch {
                // Best-effort draft preservation; the result page can still be
                // rebuilt from the session after sign-in.
            }
            navigate(loginUrl);
            return;
        }
        const epoch = accessEpoch.current;
        setBusy(true);
        setError(null);
        try {
            const reflection = record;
            if (!reflection) throw new Error('No result to save.');
            if (demoMode) {
                const saved = await api.save(
                    sessionId,
                    previewId,
                    replaceSample ? replaceKey.current : saveKey.current,
                    replaceSample,
                );
                if (epoch !== accessEpoch.current) return;
                setPanel(null);
                setCollision(null);
                setParams({ id: saved.id });
                await fetchAndSetHistory();
                return;
            }
            const answers = await api.getPreviewAnswers(sessionId, previewId);
            await upsertCheckin(user!.id, {
                week_start: reflection.weekStart,
                week_end: reflection.weekEnd,
                release_version: reflection.result.releaseId,
                answers: answers.answers,
                note: answers.note,
                result: reflection.result,
                measurement_context: {
                    variant: reflection.result.body.variant,
                    ageYears: reflection.result.body.ageAtMeasurementYears,
                    source: reflection.result.body.source,
                },
            });
            if (epoch !== accessEpoch.current) return;
            clearGuestDraft();
            setPanel(null);
            setParams({ id: reflection.id }, { replace: true });
            await fetchAndSetHistory();
        } catch (reason) {
            if (epoch !== accessEpoch.current) return;
            if (
                demoMode &&
                reason instanceof ApiFailure &&
                reason.detail.code === 'CONFLICT' &&
                record
            ) {
                try {
                    const other = await findWeek(record.weekStart);
                    if (epoch !== accessEpoch.current) return;
                    if (other) {
                        setCollision(other);
                        replaceKey.current = crypto.randomUUID();
                        setPanel('collision');
                        return;
                    }
                } catch (lookupError) {
                    if (epoch === accessEpoch.current)
                        setError(asError(lookupError));
                    return;
                }
            }
            setError(asError(reason));
        } finally {
            if (epoch === accessEpoch.current) setBusy(false);
        }
    }
    async function fetchAndSetHistory() {
        const epoch = accessEpoch.current;
        setBusy(true);
        setError(null);
        try {
            const page = await fetchHistoryPage(12);
            if (epoch !== accessEpoch.current) return;
            setItems(page);
            setCursor(nextCursorFor(page));
        } catch (reason) {
            if (epoch === accessEpoch.current) setError(asError(reason));
        } finally {
            if (epoch === accessEpoch.current) setBusy(false);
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
                      ? 'follow your weeks over time'
                      : 'compare your weeks'}
                .
            </h2>
            <p className="mt-3 text-sm leading-relaxed">
                Your current result is available as a guest. A test account lets
                you save weeks and try the full dashboard with editable sample
                history.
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
    const historyContent = (
        <>
            <h2 className="font-display text-2xl">Past weeks</h2>
            {busy ? (
                <Loading message="Loading weeks…" />
            ) : error ? (
                <Notice error={error} onRetry={fetchAndSetHistory} />
            ) : (
                <>
                    <p className="my-4 text-xs leading-relaxed">
                        Sample weeks belong to this test account. You can update
                        or delete them.
                    </p>
                    <ol className="grid gap-2">
                        {items.map((item) => (
                            <li key={item.id}>
                                <button
                                    className={`w-full cursor-pointer rounded border px-3 py-3 text-left hover:border-mint ${!isPreview && item.id === selectedId ? 'border-mint bg-[#254f48] text-cream' : 'border-[#6e8975]'}`}
                                    aria-label={`${weekLabel(item.weekStart, item.weekEnd)} | ${item.result.name} | ${weekProvenance(item)}`}
                                    onClick={() => {
                                        setParams({ id: item.id });
                                        setPanel(null);
                                        setError(null);
                                    }}
                                >
                                    <span className="flex items-center gap-2">
                                        <Portrait
                                            artwork={item.result.artwork}
                                            interactive={false}
                                            className="h-14 w-12 shrink-0"
                                        />
                                        <span className="min-w-0">
                                            <span className="block text-xs">
                                                {weekLabel(
                                                    item.weekStart,
                                                    item.weekEnd,
                                                )}
                                            </span>
                                            <span className="mt-1 block text-sm font-medium">
                                                {item.result.name}
                                            </span>
                                            <span className="mt-1 block text-xs text-[#c4d7c7]">
                                                {weeklyCodeLabel(item.result)}
                                            </span>
                                        </span>
                                    </span>
                                    <span className="mt-2 block text-xs">
                                        {weekProvenance(item)}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ol>
                    {!items.length && (
                        <p className="py-5 text-sm leading-relaxed">
                            No saved weeks yet. Your check-ins will gather here
                            when you choose to save them.
                        </p>
                    )}
                    {cursor && (
                        <button
                            className={quiet + ' mt-3 w-full'}
                            disabled={busy}
                            onClick={() => void earlier()}
                        >
                            {busy ? 'Loading…' : 'Load earlier weeks'}
                        </button>
                    )}
                </>
            )}
            <p className="mt-8 text-xs leading-relaxed text-[#c4d7c7]">
                A collection of weeks,
                <br />
                not a measure of you.
            </p>
        </>
    );
    const headings: Record<Exclude<Panel, null>, string> = {
        answers: 'Your answers',
        trends: 'Weeks over time',
        compare: 'Compare two weeks',
        export: 'Export this check-in',
        history: 'Past weeks',
        delete: 'Delete this week?',
        details: record?.sample ? 'About this example' : 'About this result',
        login: 'Your weeks, saved',
        collision: collision?.sample
            ? 'Replace this sample week?'
            : 'This week is already saved',
    };
    return (
        <div
            data-dashboard-frame
            className="fixed inset-0 flex h-dvh flex-col overflow-hidden bg-forest"
        >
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
                caption="My reflections"
                actions={
                    <>
                        <button
                            className={
                                quiet +
                                ' size-11 px-0 hover:text-mint lg:hidden'
                            }
                            aria-label="Past weeks"
                            title="Past weeks"
                            onClick={() => open('history')}
                        >
                            <History className="size-4" aria-hidden="true" />
                        </button>
                        <Link
                            className={
                                primary +
                                ' whitespace-nowrap max-sm:px-3 max-sm:py-2'
                            }
                            to="/checkin"
                        >
                            <span className="sm:hidden">Check in</span>
                            <span className="hidden sm:inline">
                                New check-in
                            </span>
                        </Link>
                    </>
                }
            />
            <div className="relative flex min-h-0 flex-1">
                <aside
                    aria-label="Reflection history"
                    className="hidden w-[240px] shrink-0 overflow-y-auto border-r border-[#496b60] bg-[#0b3435]/90 px-4 py-6 lg:block"
                >
                    {signedIn ? historyContent : loginPrompt('history')}
                </aside>
                <main
                    id="main"
                    tabIndex={-1}
                    className="flex min-h-0 min-w-0 flex-1 overflow-hidden px-3 py-3 sm:px-6 lg:px-8 [@media(max-height:520px)]:py-2"
                >
                    {accountError ? (
                        <div className="m-auto max-w-md">
                            <Notice
                                error={accountError}
                                onRetry={() => void refreshAccount()}
                            />
                        </div>
                    ) : error ? (
                        <div className="m-auto max-w-md">
                            <Notice
                                error={error}
                                onRetry={() => void loadSelectedReflection()}
                            />
                            <p className="mt-3 text-sm">
                                If an older saved link has changed, open your
                                history to choose a week.
                            </p>
                            <button
                                className={secondary + ' mt-4'}
                                onClick={() => setParams({})}
                            >
                                Open my history
                            </button>
                        </div>
                    ) : selectedReflection === null &&
                      !error &&
                      signedIn &&
                      !isPreview &&
                      selectedId ? (
                        <Loading message="Finding your clearing…" />
                    ) : record ? (
                        <ReflectionOverview
                            record={record}
                            preview={isPreview}
                            signedIn={signedIn}
                            sessionId={sessionId}
                            busy={busy}
                            buildChanged={params.get('buildChanged') === '1'}
                            save={() => save()}
                            open={open}
                        />
                    ) : (
                        <div className="m-auto grid max-w-lg justify-items-center text-center">
                            <SeatedMimu className="h-[min(24dvh,180px)] w-40" />
                            <h1 className="font-display text-3xl">
                                {signedIn
                                    ? 'Room for your next week.'
                                    : params.has('id')
                                      ? 'Log in to open your saved week.'
                                      : 'A little space for this week.'}
                            </h1>
                            <p className="mt-3 text-sm leading-relaxed">
                                {signedIn
                                    ? 'Start a check-in to add a week to your clearing.'
                                    : 'Answer the check-in to meet this week’s Mimu. You can see your result before logging in.'}
                            </p>
                            <div className="mt-4 flex flex-wrap justify-center gap-3">
                                <Link className={primary} to="/checkin">
                                    Start my check-in
                                </Link>
                                {!signedIn && (
                                    <Link className={secondary} to={loginUrl}>
                                        Log in to a test account
                                    </Link>
                                )}
                            </div>
                        </div>
                    )}
                </main>
            </div>
            {error && !panel && (
                <Dialog
                    title="This action could not finish"
                    onClose={() => setError(null)}
                >
                    <Notice error={error} />
                </Dialog>
            )}
            {panel && (
                <Dialog
                    title={headings[panel]}
                    onClose={() => {
                        setPanel(null);
                        setError(null);
                    }}
                >
                    {error && panel !== 'delete' && <Notice error={error} />}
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
                                {weekLabel(
                                    collision.weekStart,
                                    collision.weekEnd,
                                )}{' '}
                                already has{' '}
                                {collision.sample
                                    ? 'a sample week'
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
                                        disabled={busy}
                                        onClick={() =>
                                            void save({
                                                id: collision.id,
                                                expectedRevision:
                                                    collision.revision,
                                            })
                                        }
                                    >
                                        {busy
                                            ? 'Saving…'
                                            : 'Replace sample with my check-in'}
                                    </button>
                                ) : (
                                    <Link
                                        className={primary}
                                        to={`/checkin?retake=${encodeURIComponent(collision.id)}`}
                                    >
                                        Open the existing week’s Update flow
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
                                    : loadSavedAnswers(record.id)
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
                            exportSaved={
                                isPreview || demoMode
                                    ? undefined
                                    : async (selection) => {
                                          const stored = await loadSavedRecord(
                                              record.id,
                                          );
                                          return buildExport(
                                              record,
                                              stored.answers,
                                              stored.note,
                                              selection,
                                          );
                                      }
                            }
                        />
                    ) : record && panel === 'trends' && signedIn ? (
                        <WeeklyTrends
                            items={items}
                            current={record}
                            hasEarlier={!!cursor}
                            loadEarlier={earlier}
                            busy={busy}
                        />
                    ) : record && panel === 'compare' && signedIn ? (
                        <ComparePanel current={record} items={items} />
                    ) : record && panel === 'delete' && signedIn ? (
                        <>
                            <p className="text-sm leading-relaxed">
                                Delete{' '}
                                {record.sample
                                    ? 'this sample week'
                                    : 'your saved check-in'}{' '}
                                for{' '}
                                {weekLabel(record.weekStart, record.weekEnd)}?
                                This cannot be undone.
                            </p>
                            {record.sample && (
                                <p className="mt-3 text-sm">
                                    It will stay deleted when you log in again.
                                </p>
                            )}
                            {error && <Notice error={error} />}
                            <DialogActions>
                                <button
                                    className={primary}
                                    disabled={busy}
                                    onClick={async () => {
                                        const epoch = accessEpoch.current;
                                        setBusy(true);
                                        setError(null);
                                        try {
                                            if (demoMode) {
                                                await api.removeReflection(
                                                    record.id,
                                                    record.revision,
                                                );
                                            } else {
                                                const { error: supabaseError } =
                                                    await supabase
                                                        .from('weekly_checkins')
                                                        .delete()
                                                        .eq('id', record.id)
                                                        .eq(
                                                            'user_id',
                                                            user!.id,
                                                        );
                                                if (supabaseError)
                                                    throw asError(
                                                        supabaseError,
                                                    );
                                            }
                                            if (epoch !== accessEpoch.current)
                                                return;
                                            setPanel(null);
                                            setParams({});
                                            await fetchAndSetHistory();
                                        } catch (reason) {
                                            if (epoch === accessEpoch.current)
                                                setError(asError(reason));
                                        } finally {
                                            if (epoch === accessEpoch.current)
                                                setBusy(false);
                                        }
                                    }}
                                >
                                    {busy ? 'Deleting…' : 'Delete this week'}
                                </button>
                                <button
                                    className={secondary}
                                    onClick={() => setPanel(null)}
                                >
                                    Keep this week
                                </button>
                            </DialogActions>
                        </>
                    ) : null}
                </Dialog>
            )}
        </div>
    );
}
