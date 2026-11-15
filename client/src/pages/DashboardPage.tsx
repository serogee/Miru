import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { AnswersResponse, Reflection } from '../../../shared/contracts';
import { asError, useResource, useServices } from '../app/Services';
import {
    Dialog,
    Header,
    inputStyle,
    Loading,
    Notice,
    paper,
    Portrait,
    primary,
    quiet,
    SeatedMimu,
    secondary,
    title,
    weekLabel,
} from '../components/ui/primitives';
import clearing from '../assets/images/home/clearing-base-wide.webp';
import trees from '../assets/images/home/distant-trees.webp';

type Panel =
    | 'answers'
    | 'trends'
    | 'compare'
    | 'export'
    | 'history'
    | 'delete'
    | null;
export function DashboardPage() {
    const { api, account, accountError, refreshAccount } = useServices();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const sessionId = params.get('session');
    const previewId = params.get('preview');
    const isPreview = !!(sessionId && previewId);
    const [source, setSource] = useState<'saved' | 'examples'>('saved');
    const [items, setItems] = useState<Reflection[]>([]);
    const [cursor, setCursor] = useState<string | null>(null);
    const [panel, setPanel] = useState<Panel>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    const saveKey = useRef(crypto.randomUUID());
    const history = useResource(
        async (signal) => {
            const page = await api.listHistory({ source, limit: 12 }, signal);
            return page;
        },
        [api, source, account?.signedIn],
    );
    useEffect(() => {
        if (history.value) {
            setItems(history.value.items);
            setCursor(history.value.nextCursor);
        }
    }, [history.value]);
    const selectedId = params.get('id') || items[0]?.id;
    const selected = useResource(
        async (signal) => {
            if (isPreview)
                return (await api.getPreview(sessionId!, previewId!, signal))
                    .reflection;
            if (selectedId) return api.getReflection(selectedId, signal);
            return null;
        },
        [api, isPreview, sessionId, previewId, selectedId],
    );
    const record = selected.value;
    async function save() {
        if (!sessionId || !previewId) return;
        if (!account?.signedIn) {
            navigate(
                `/login?returnTo=${encodeURIComponent('/dashboard?' + params.toString())}`,
            );
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const value = await api.save(sessionId, previewId, saveKey.current);
            setSource('saved');
            setParams({ id: value.id });
            history.reload();
        } catch (reason) {
            setError(asError(reason));
        } finally {
            setBusy(false);
        }
    }
    const choose = (id: string) => {
        setParams({ id });
        setPanel(null);
        setError(null);
    };
    const historyContent = (
        <>
            <h2 className="font-display text-2xl">Past weeks</h2>
            <div className="mb-4 mt-4 flex gap-1 rounded border border-[#759174] p-1">
                <button
                    className={`${quiet} flex-1 ${source === 'saved' ? 'bg-mint text-ink' : ''}`}
                    onClick={() => {
                        setSource('saved');
                        setParams({});
                    }}
                >
                    My weeks
                </button>
                <button
                    className={`${quiet} flex-1 ${source === 'examples' ? 'bg-mint text-ink' : ''}`}
                    onClick={() => {
                        setSource('examples');
                        setParams({});
                    }}
                >
                    Examples
                </button>
            </div>
            {history.loading ? (
                <Loading message="Loading weeks…" />
            ) : history.error ? (
                <Notice error={history.error} onRetry={history.reload} />
            ) : (
                <>
                    <ol className="grid gap-2">
                        {items.map((item) => (
                            <li key={item.id}>
                                <button
                                    onClick={() => choose(item.id)}
                                    className={`w-full cursor-pointer rounded border px-3 py-3 text-left hover:border-mint ${!isPreview && item.id === selectedId ? 'border-mint bg-[#254f48] text-cream' : 'border-[#6e8975]'}`}
                                >
                                    <span className="block text-xs">
                                        {weekLabel(
                                            item.weekStart,
                                            item.weekEnd,
                                        )}
                                    </span>
                                    <span className="mt-1 block text-sm font-medium">
                                        {item.result.name}
                                    </span>
                                    {item.sample && (
                                        <span className="mt-1 block text-xs">
                                            Illustrative example
                                        </span>
                                    )}
                                </button>
                            </li>
                        ))}
                    </ol>
                    {!items.length && (
                        <p className="py-5 text-sm leading-relaxed">
                            No saved weeks yet. Your check-ins will gather here
                            when you are ready.
                        </p>
                    )}
                    {cursor && (
                        <button
                            className={quiet + ' mt-3 w-full'}
                            disabled={busy}
                            onClick={async () => {
                                setBusy(true);
                                try {
                                    const page = await api.listHistory({
                                        source,
                                        cursor,
                                        limit: 12,
                                    });
                                    setItems((value) => [
                                        ...value,
                                        ...page.items,
                                    ]);
                                    setCursor(page.nextCursor);
                                } catch (reason) {
                                    setError(asError(reason));
                                } finally {
                                    setBusy(false);
                                }
                            }}
                        >
                            Load earlier weeks
                        </button>
                    )}
                </>
            )}
            <p className="mt-8 text-xs leading-relaxed opacity-85">
                A collection of weeks,
                <br />
                not a measure of you.
            </p>
        </>
    );
    return (
        <div className="relative flex h-dvh min-h-[540px] flex-col overflow-hidden bg-forest">
            <img
                src={trees}
                width={1671}
                height={941}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 [image-rendering:pixelated]"
            />
            <Header
                caption="My reflections"
                actions={
                    <>
                        <button
                            className={quiet + ' lg:hidden'}
                            onClick={() => setPanel('history')}
                        >
                            Past weeks
                        </button>
                        <Link className={primary} to="/checkin">
                            New check-in
                        </Link>
                    </>
                }
            />
            <div className="relative flex min-h-0 flex-1">
                <aside className="hidden w-[254px] shrink-0 overflow-y-auto border-r border-[#496b60] bg-[#0b3435]/90 px-5 py-7 lg:block">
                    {historyContent}
                </aside>
                <main
                    id="main"
                    tabIndex={-1}
                    className="min-w-0 flex-1 overflow-y-auto px-5 py-7 sm:px-9"
                >
                    <div className="mx-auto max-w-[1130px]">
                        <div className="flex flex-wrap items-end justify-between gap-3">
                            <div>
                                <p className="mb-2 text-xs text-[#c4d7c7]">
                                    {record
                                        ? weekLabel(
                                              record.weekStart,
                                              record.weekEnd,
                                          )
                                        : 'Your weekly reflections'}
                                </p>
                                <h1 className={title}>Your little clearing.</h1>
                            </div>
                            {record?.sample && (
                                <span className="border-b border-[#8fa57e] pb-1 text-xs">
                                    Illustrative example
                                </span>
                            )}
                            {isPreview && (
                                <span className="border-b border-[#8fa57e] pb-1 text-xs">
                                    Unsaved result
                                </span>
                            )}
                        </div>
                        {accountError && (
                            <Notice
                                error={accountError}
                                onRetry={() => void refreshAccount()}
                            />
                        )}
                        {error && <Notice error={error} />}
                        {selected.error ? (
                            <div className={paper + ' mt-8'}>
                                <Notice
                                    error={selected.error}
                                    onRetry={selected.reload}
                                />
                                <Link className={secondary} to="/login">
                                    Open demo sign-in
                                </Link>
                                <button
                                    className={quiet}
                                    onClick={() => {
                                        setParams({});
                                        selected.reload();
                                    }}
                                >
                                    Return to saved weeks
                                </button>
                            </div>
                        ) : selected.loading || history.loading ? (
                            <Loading />
                        ) : record ? (
                            <>
                                <div className="mt-5 grid items-center gap-5 md:grid-cols-[minmax(220px,1fr)_minmax(300px,1.1fr)] xl:gap-10">
                                    <div className="relative grid h-[280px] place-items-center sm:h-[355px] xl:h-[440px]">
                                        <img
                                            src={clearing}
                                            width={2112}
                                            height={745}
                                            alt=""
                                            className="pointer-events-none absolute -bottom-1 -left-[55%] w-[210%] max-w-none [image-rendering:pixelated]"
                                        />
                                        <span
                                            aria-hidden="true"
                                            className="absolute bottom-[calc(8%+7px)] left-1/2 h-3 w-[105px] -translate-x-1/2 rounded-[50%] bg-[#061e20]/70 blur-[4px]"
                                        />
                                        <Portrait
                                            artwork={record.result.artwork}
                                            priority
                                            className="absolute bottom-[8%] left-1/2 z-10 h-[72%] w-[64%] max-w-[255px] -translate-x-1/2"
                                        />
                                    </div>
                                    <div className="relative grid gap-4">
                                        <section className={paper}>
                                            <div className="flex items-baseline justify-between gap-4">
                                                <h2 className="font-display text-[30px] font-normal tracking-[-0.04em]">
                                                    {record.result.name}
                                                </h2>
                                                <span className="text-xs font-semibold">
                                                    {record.result.code ||
                                                        'Unresolved'}
                                                </span>
                                            </div>
                                            <p className="mt-2 text-xs leading-relaxed">
                                                {record.result.description}
                                            </p>
                                            <dl className="mt-5 grid gap-3">
                                                {record.result.categories.map(
                                                    (dimension) => (
                                                        <div
                                                            key={dimension.id}
                                                            className="grid grid-cols-[85px_1fr_auto] items-center gap-3 text-xs"
                                                        >
                                                            <dt>
                                                                {
                                                                    dimension.label
                                                                }
                                                            </dt>
                                                            <dd className="relative h-1.5 rounded bg-[#d2dbc1]">
                                                                <span
                                                                    className="absolute inset-y-0 left-0 rounded bg-[#346757]"
                                                                    style={{
                                                                        width: `${dimension.percentage ?? 0}%`,
                                                                    }}
                                                                />
                                                            </dd>
                                                            <dd className="min-w-14 text-right">
                                                                {dimension.percentage ===
                                                                null
                                                                    ? 'Not sure'
                                                                    : `${Math.round(dimension.percentage)}%`}
                                                            </dd>
                                                        </div>
                                                    ),
                                                )}
                                            </dl>
                                            <p className="mt-4 text-xs leading-relaxed">
                                                {record.result.body.variant
                                                    .charAt(0)
                                                    .toUpperCase() +
                                                    record.result.body.variant.slice(
                                                        1,
                                                    )}{' '}
                                                build
                                                {record.result.body.source ===
                                                'default'
                                                    ? ' · default artwork'
                                                    : ' · from measurement profile'}
                                                {record.result.body.reason
                                                    ? `. ${record.result.body.reason}`
                                                    : ''}
                                            </p>
                                        </section>
                                        <section
                                            className={
                                                paper +
                                                ' grid gap-4 py-4 sm:py-5'
                                            }
                                            aria-label="AI features"
                                        >
                                            <div>
                                                <h2 className="font-display text-lg">
                                                    AI description
                                                </h2>
                                                <p className="mt-1 text-xs">
                                                    Unavailable in this demo.
                                                </p>
                                            </div>
                                            <div>
                                                <h2 className="font-display text-lg">
                                                    Recommendation
                                                </h2>
                                                <p className="mt-1 text-xs">
                                                    No AI recommendation has
                                                    been generated.
                                                </p>
                                            </div>
                                        </section>
                                        <nav
                                            aria-label="Reflection tools"
                                            className="flex flex-wrap justify-between gap-1 border-t border-[#69846e] pt-1"
                                        >
                                            {(
                                                [
                                                    'answers',
                                                    'trends',
                                                    'compare',
                                                    'export',
                                                ] as const
                                            ).map((value) => (
                                                <button
                                                    key={value}
                                                    className={
                                                        quiet + ' capitalize'
                                                    }
                                                    disabled={
                                                        isPreview &&
                                                        value === 'export'
                                                    }
                                                    onClick={() =>
                                                        setPanel(value)
                                                    }
                                                >
                                                    {value
                                                        .charAt(0)
                                                        .toUpperCase() +
                                                        value.slice(1)}
                                                </button>
                                            ))}
                                        </nav>
                                    </div>
                                </div>
                                <div className="mt-5 flex flex-wrap items-center gap-3">
                                    {isPreview ? (
                                        <>
                                            <button
                                                className={primary}
                                                disabled={busy}
                                                onClick={() => void save()}
                                            >
                                                {busy
                                                    ? 'Saving…'
                                                    : account?.signedIn
                                                      ? 'Save this check-in'
                                                      : 'Log in to save this check-in'}
                                            </button>
                                            <Link
                                                className={secondary}
                                                to={`/checkin?session=${encodeURIComponent(sessionId!)}`}
                                            >
                                                Review my answers
                                            </Link>
                                            <p className="text-xs">
                                                This result stays unsaved until
                                                you choose to save it.
                                            </p>
                                        </>
                                    ) : (
                                        !record.sample && (
                                            <>
                                                <Link
                                                    className={secondary}
                                                    to={`/checkin?retake=${encodeURIComponent(record.id)}`}
                                                >
                                                    Update this week
                                                </Link>
                                                <button
                                                    className={quiet}
                                                    onClick={() =>
                                                        setPanel('delete')
                                                    }
                                                >
                                                    Delete this week
                                                </button>
                                                <span className="ml-auto text-xs">
                                                    Saved · revision{' '}
                                                    {record.revision}
                                                </span>
                                            </>
                                        )
                                    )}
                                </div>
                                <details className="mt-6 max-w-2xl pb-6 text-xs">
                                    <summary className="min-h-11 cursor-pointer py-3 hover:underline">
                                        How this result was chosen
                                    </summary>
                                    <p className="leading-relaxed">
                                        {record.result.disclosure}
                                    </p>
                                    <p className="mt-2">
                                        Assessment: {record.result.releaseId}.
                                        Profile revision:{' '}
                                        {record.result.profileRevision}.{' '}
                                        {record.result.status === 'partial' &&
                                            'At least one dimension has only Not sure answers, so no complete code is assigned.'}
                                    </p>
                                    <Link
                                        className={quiet + ' -ml-2'}
                                        to="/mimu-forms"
                                    >
                                        Read the form guide
                                    </Link>
                                </details>
                            </>
                        ) : (
                            <div className="mx-auto mt-6 grid max-w-lg justify-items-center text-center">
                                <SeatedMimu className="h-60 w-48" />
                                <h2 className="font-display text-3xl">
                                    Room for your first week.
                                </h2>
                                <p className="mt-3 text-sm leading-relaxed">
                                    Take a few minutes for your week, or see how
                                    illustrative examples look in the clearing.
                                </p>
                                <div className="mt-6 flex flex-wrap justify-center gap-3">
                                    <Link className={primary} to="/checkin">
                                        Start my check-in
                                    </Link>
                                    <button
                                        className={secondary}
                                        onClick={() => {
                                            setSource('examples');
                                            setParams({});
                                        }}
                                    >
                                        Show example history
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </main>
            </div>
            {panel && (
                <Dialog
                    title={
                        {
                            answers: 'Your answers',
                            trends: 'Weeks over time',
                            compare: 'Compare two weeks',
                            export: 'Export this check-in',
                            history: 'Past weeks',
                            delete: 'Delete this week?',
                        }[panel]
                    }
                    onClose={() => setPanel(null)}
                >
                    {panel === 'history' ? (
                        <div className="rounded bg-forest p-4 text-cream">
                            {historyContent}
                        </div>
                    ) : record && panel === 'answers' ? (
                        <AnswersPanel
                            load={(signal) =>
                                isPreview
                                    ? api.getPreviewAnswers(
                                          sessionId!,
                                          previewId!,
                                          signal,
                                      )
                                    : api.getAnswers(record.id, signal)
                            }
                            recordId={isPreview ? previewId! : record.id}
                        />
                    ) : record && panel === 'export' ? (
                        <ExportPanel record={record} />
                    ) : panel === 'trends' ? (
                        <TrendsPanel items={items} />
                    ) : record && panel === 'compare' ? (
                        <ComparePanel current={record} items={items} />
                    ) : (
                        panel === 'delete' &&
                        record && (
                            <>
                                <p className="text-sm leading-relaxed">
                                    Delete the saved check-in for{' '}
                                    {weekLabel(
                                        record.weekStart,
                                        record.weekEnd,
                                    )}
                                    ? This cannot be undone.
                                </p>
                                {error && <Notice error={error} />}
                                <div className="mt-6 flex gap-3">
                                    <button
                                        className={primary}
                                        disabled={busy}
                                        onClick={async () => {
                                            setBusy(true);
                                            setError(null);
                                            try {
                                                await api.removeReflection(
                                                    record.id,
                                                    record.revision,
                                                );
                                                setPanel(null);
                                                setParams({});
                                                history.reload();
                                            } catch (reason) {
                                                setError(asError(reason));
                                            } finally {
                                                setBusy(false);
                                            }
                                        }}
                                    >
                                        {busy
                                            ? 'Deleting…'
                                            : 'Delete this week'}
                                    </button>
                                    <button
                                        className={secondary}
                                        onClick={() => setPanel(null)}
                                    >
                                        Keep this week
                                    </button>
                                </div>
                            </>
                        )
                    )}
                </Dialog>
            )}
        </div>
    );
}
function AnswersPanel({
    load,
    recordId,
}: {
    load: (signal: AbortSignal) => Promise<AnswersResponse>;
    recordId: string;
}) {
    const data = useResource(load, [recordId]);
    return data.loading ? (
        <Loading message="Loading answers…" />
    ) : data.error ? (
        <Notice error={data.error} onRetry={data.reload} />
    ) : (
        data.value && (
            <>
                <p className="mb-4 text-xs">
                    Questionnaire release: {data.value.releaseId}
                </p>
                <ol className="grid gap-4">
                    {data.value.answers.map((answer, i) => (
                        <li
                            key={answer.questionId}
                            className="border-b border-[#bac6a4] pb-3"
                        >
                            <p className="text-xs">
                                {answer.category} · {i + 1}
                            </p>
                            <p className="mt-1 text-sm">{answer.question}</p>
                            <p className="mt-2 text-sm font-semibold">
                                {answer.choice}
                            </p>
                        </li>
                    ))}
                </ol>
                <h3 className="mt-6 font-display text-xl">Weekly note</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm">
                    {data.value.note || 'No note added.'}
                </p>
            </>
        )
    );
}
function TrendsPanel({ items }: { items: Reflection[] }) {
    const ordered = [...items].sort((a, b) =>
        a.weekStart.localeCompare(b.weekStart),
    );
    if (items.length < 2)
        return (
            <p className="text-sm leading-relaxed">
                Two saved weeks are needed to see a trend. You can also select
                Examples in Past weeks to inspect the sample history.
            </p>
        );
    return (
        <>
            <p className="mb-5 text-sm leading-relaxed">
                Loaded weeks only. Percentages describe your responses, not a
                health score. Missing dimensions stay unresolved.{' '}
                {items[0]?.sample && 'These are illustrative examples.'}
            </p>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-xs">
                    <caption className="sr-only">
                        Dimension percentages by week
                    </caption>
                    <thead>
                        <tr>
                            <th className="p-2">Week</th>
                            {ordered[0].result.dimensions.map((d) => (
                                <th key={d.id} className="p-2">
                                    {d.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {ordered.map((item) => (
                            <tr
                                key={item.id}
                                className="border-t border-[#bac6a4]"
                            >
                                <th className="p-2 font-normal">
                                    {item.weekStart}
                                </th>
                                {item.result.dimensions.map((d) => (
                                    <td key={d.id} className="p-2">
                                        {d.percentage === null
                                            ? 'Unresolved'
                                            : `${Math.round(d.percentage)}%`}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </>
    );
}
function ComparePanel({
    current,
    items,
}: {
    current: Reflection;
    items: Reflection[];
}) {
    const options = items.filter((item) => item.id !== current.id);
    const [otherId, setOtherId] = useState(options[0]?.id || '');
    const other = options.find((item) => item.id === otherId);
    return !other ? (
        <p className="text-sm">
            Load another week from history to compare it with this result.
        </p>
    ) : (
        <>
            <label className="grid gap-2 text-sm">
                Compare with
                <select
                    className={inputStyle}
                    value={otherId}
                    onChange={(event) => setOtherId(event.target.value)}
                >
                    {options.map((item) => (
                        <option key={item.id} value={item.id}>
                            {item.weekStart} · {item.result.name}
                        </option>
                    ))}
                </select>
            </label>
            <div className="mt-5 grid grid-cols-2 gap-3">
                {[current, other].map((item) => (
                    <section
                        key={item.id}
                        className="min-w-0 rounded border border-[#8fa57e] p-3"
                    >
                        <Portrait
                            artwork={item.result.artwork}
                            className="mx-auto h-44 w-full"
                        />
                        <h3 className="mt-2 font-display text-xl">
                            {item.result.name}
                        </h3>
                        <p className="mt-1 text-xs">
                            {item.weekStart} · {item.result.body.variant}
                        </p>
                        <dl className="mt-4 grid gap-2 text-xs">
                            {item.result.dimensions.map((d) => (
                                <div key={d.id}>
                                    <dt>{d.label}</dt>
                                    <dd>
                                        {d.percentage === null
                                            ? 'Unresolved'
                                            : `${Math.round(d.percentage)}%`}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                ))}
            </div>
            <p className="mt-4 text-xs leading-relaxed">
                Each result keeps its own assessment and profile versions.
                Differences can reflect a different release or measurement
                context.
            </p>
        </>
    );
}
function ExportPanel({ record }: { record: Reflection }) {
    const { api } = useServices();
    const [answers, setAnswers] = useState(true);
    const [result, setResult] = useState(true);
    const [format, setFormat] = useState<'json' | 'text'>('text');
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    return (
        <form
            onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                setError(null);
                try {
                    const blob = await api.exportReflection(record.id, {
                        answers,
                        result,
                        format,
                    });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `miru-${record.weekStart}.${format === 'json' ? 'json' : 'txt'}`;
                    link.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
                    setDone(true);
                } catch (reason) {
                    setError(asError(reason));
                } finally {
                    setBusy(false);
                }
            }}
        >
            <p className="text-sm leading-relaxed">
                Choose what to include. Date of birth, measurements and AI
                content are excluded.
            </p>
            <fieldset disabled={busy} className="mt-5 grid gap-4">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <input
                        type="checkbox"
                        className="size-5"
                        checked={answers}
                        onChange={(event) => setAnswers(event.target.checked)}
                    />
                    Answers and weekly note
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <input
                        type="checkbox"
                        className="size-5"
                        checked={result}
                        onChange={(event) => setResult(event.target.checked)}
                    />
                    Calculated result and versions
                </label>
                <label className="grid gap-2 text-sm">
                    File format
                    <select
                        className={inputStyle}
                        value={format}
                        onChange={(event) =>
                            setFormat(event.target.value as 'json' | 'text')
                        }
                    >
                        <option value="text">Plain text</option>
                        <option value="json">JSON</option>
                    </select>
                </label>
                {error && <Notice error={error} />}
                {done && <Notice>Your export is ready in downloads.</Notice>}
                <button
                    type="submit"
                    className={primary + ' justify-self-start'}
                    disabled={!answers && !result}
                >
                    {busy ? 'Preparing…' : 'Download export'}
                </button>
            </fieldset>
        </form>
    );
}
