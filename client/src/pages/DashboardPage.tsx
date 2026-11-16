import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { Reflection } from '../../../shared/contracts';
import { asError, useResource, useServices } from '../app/Services';
import {
    Dialog,
    Header,
    Loading,
    Notice,
    Portrait,
    primary,
    quiet,
    SeatedMimu,
    secondary,
    weekLabel,
} from '../components/ui/primitives';
import clearing from '../assets/images/home/clearing-base-wide.webp';
import trees from '../assets/images/home/distant-trees.webp';
import {
    ClipboardList,
    Download,
    GitCompareArrows,
    History,
    Info,
    TrendingUp,
} from 'lucide-react';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import {
    AnswersPanel,
    ComparePanel,
    ExportPanel,
    ResultDetails,
    TrendsPanel,
    weeklyCodeLabel,
} from './DashboardPanels';

type Panel =
    | 'answers'
    | 'trends'
    | 'compare'
    | 'export'
    | 'history'
    | 'delete'
    | 'details'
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
                                    aria-label={`${weekLabel(item.weekStart, item.weekEnd)} ${item.result.name}${item.sample ? ' Illustrative example' : ''}`}
                                    className={`w-full cursor-pointer rounded border px-3 py-3 text-left hover:border-mint ${!isPreview && item.id === selectedId ? 'border-mint bg-[#254f48] text-cream' : 'border-[#6e8975]'}`}
                                >
                                    <span className="flex items-center gap-2">
                                        <Portrait
                                            artwork={item.result.artwork}
                                            interactive={false}
                                            className="h-14 w-12 shrink-0"
                                        />
                                        <span>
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
            <Header
                caption="My reflections"
                actions={
                    <>
                        <button
                            className={quiet + ' lg:hidden'}
                            onClick={() => setPanel('history')}
                        >
                            <History className="size-4" />
                            <span className="hidden min-[360px]:inline">
                                Past weeks
                            </span>
                            <span className="sr-only min-[360px]:hidden">
                                Past weeks
                            </span>
                        </button>
                        <Link className={primary} to="/checkin">
                            New check-in
                        </Link>
                    </>
                }
            />
            <div className="relative flex min-h-0 flex-1">
                <aside
                    aria-label="Reflection history"
                    className="hidden w-[240px] shrink-0 overflow-y-auto border-r border-[#496b60] bg-[#0b3435]/90 px-4 py-6 lg:block"
                >
                    {historyContent}
                </aside>
                <main
                    id="main"
                    tabIndex={-1}
                    className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden px-3 py-3 sm:px-6 lg:px-8 [@media(max-height:520px)]:py-2"
                >
                    <div className="mx-auto flex w-full max-w-[1130px] shrink-0 items-center justify-between gap-3">
                        <div>
                            <p className="text-[10px] text-[#c4d7c7] sm:text-[11px]">
                                {record
                                    ? weekLabel(
                                          record.weekStart,
                                          record.weekEnd,
                                      )
                                    : 'Your weekly reflections'}
                            </p>
                            <h1 className="mt-1 whitespace-nowrap font-display text-[clamp(20px,3vw,40px)] leading-tight tracking-[-.04em] [@media(max-height:520px)]:text-2xl">
                                Your little clearing.
                            </h1>
                        </div>
                        {record && (
                            <div className="flex shrink-0 items-center gap-1">
                                <Portrait
                                    artwork={record.result.artwork}
                                    priority
                                    className="h-11 w-9 sm:hidden"
                                />
                                <span className="max-w-12 text-right text-[10px] sm:max-w-24 sm:text-[11px]">
                                    {isPreview
                                        ? 'Unsaved result'
                                        : record.sample
                                          ? 'Illustrative example'
                                          : `Saved · revision ${record.revision}`}
                                </span>
                            </div>
                        )}
                    </div>
                    {accountError && (
                        <Notice
                            error={accountError}
                            onRetry={() => void refreshAccount()}
                        />
                    )}
                    {selected.error ? (
                        <section className="m-auto max-w-md">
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
                                Back to saved weeks
                            </button>
                        </section>
                    ) : selected.loading || history.loading ? (
                        <Loading message="Finding your clearing…" />
                    ) : record ? (
                        <>
                            <div className="mx-auto grid min-h-0 w-full max-w-[1130px] flex-1 items-center gap-3 sm:grid-cols-[.85fr_1.15fr] [@media(min-width:640px)_and_(max-height:520px)]:grid-cols-[.6fr_1.5fr_.9fr]">
                                <div
                                    data-clearing-scene
                                    className="relative hidden h-full min-h-0 sm:block"
                                >
                                    <img
                                        src={clearing}
                                        width={1671}
                                        height={941}
                                        alt=""
                                        className="pointer-events-none absolute inset-0 h-full w-full object-contain object-bottom [image-rendering:pixelated]"
                                    />
                                    <span
                                        aria-hidden="true"
                                        className="absolute bottom-[calc(8%+7px)] left-1/2 h-3 w-[34%] -translate-x-1/2 rounded-[50%] bg-[#061e20]/70 blur-[4px]"
                                    />
                                    <Portrait
                                        artwork={record.result.artwork}
                                        priority
                                        className="absolute bottom-[8%] left-1/2 z-10 h-[72%] w-[68%] max-w-[310px] -translate-x-1/2"
                                    />
                                </div>
                                <div className="flex min-h-0 flex-col justify-center gap-2 [@media(min-width:640px)_and_(max-height:520px)]:contents">
                                    <section
                                        aria-label="Overview statistics"
                                        className="rounded-[7px] border border-[#b6c59b] bg-cream p-3 text-ink sm:p-4 lg:p-5 [@media(max-height:520px)]:p-2"
                                    >
                                        <div className="relative">
                                            <h2 className="pr-10 font-display text-[clamp(22px,2.5vw,30px)] leading-tight tracking-[-.04em]">
                                                {record.result.name}
                                            </h2>
                                            <button
                                                className="absolute -right-2 -top-2 grid size-11 place-items-center rounded hover:bg-[#dce4c8]"
                                                aria-label="How this result was chosen"
                                                onClick={() =>
                                                    setPanel('details')
                                                }
                                            >
                                                <Info className="size-5" />
                                            </button>
                                        </div>
                                        <div className="mb-2 mt-1 flex flex-wrap gap-x-4 gap-y-1 pr-7 text-[11px]">
                                            <span>
                                                Form:{' '}
                                                <strong>
                                                    {record.result.code ||
                                                        'Unresolved'}
                                                </strong>
                                            </span>
                                            <span>
                                                Weekly:{' '}
                                                <strong>
                                                    {weeklyCodeLabel(
                                                        record.result,
                                                    )}
                                                </strong>
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3 sm:gap-5">
                                            {[
                                                {
                                                    label: 'Form',
                                                    values: record.result
                                                        .dimensions,
                                                },
                                                {
                                                    label: 'Context',
                                                    values: record.result.categories.filter(
                                                        (d) =>
                                                            !record.result.dimensions.some(
                                                                (f) =>
                                                                    f.id ===
                                                                    d.id,
                                                            ),
                                                    ),
                                                },
                                            ].map((group) => (
                                                <section
                                                    key={group.label}
                                                    aria-label={
                                                        group.label +
                                                        ' statistics'
                                                    }
                                                >
                                                    <h3 className="mb-1 border-b border-[#bac6a4] pb-1 text-[10px] font-semibold uppercase tracking-wider">
                                                        {group.label}
                                                    </h3>
                                                    <dl className="grid">
                                                        {group.values.map(
                                                            (d) => (
                                                                <div
                                                                    data-stat-row
                                                                    key={d.id}
                                                                    className="grid min-h-6 grid-cols-[16px_1fr_auto] items-center gap-1 text-[11px] sm:text-xs [@media(max-height:520px)]:min-h-[22px]"
                                                                >
                                                                    <CategoryIcon
                                                                        id={
                                                                            d.id
                                                                        }
                                                                        className="size-4"
                                                                    />
                                                                    <dt className="leading-tight">
                                                                        {
                                                                            d.label
                                                                        }
                                                                        <span
                                                                            aria-hidden="true"
                                                                            className="mt-1 block h-0.5 rounded bg-[#cbd5b6]"
                                                                        >
                                                                            <span
                                                                                className="block h-full rounded bg-[#346757]"
                                                                                style={{
                                                                                    width: `${d.percentage ?? 0}%`,
                                                                                }}
                                                                            />
                                                                        </span>
                                                                    </dt>
                                                                    <dd className="text-right tabular-nums">
                                                                        {d.percentage ===
                                                                        null
                                                                            ? '?'
                                                                            : `${Math.round(d.percentage)}%`}
                                                                    </dd>
                                                                </div>
                                                            ),
                                                        )}
                                                    </dl>
                                                </section>
                                            ))}
                                        </div>
                                    </section>
                                    <div className="grid gap-1 [@media(min-width:640px)_and_(max-height:520px)]:self-center">
                                        <section
                                            aria-label="AI features"
                                            className="rounded-[7px] border border-[#b6c59b] bg-cream px-3 py-2 text-ink sm:px-4 sm:py-3"
                                        >
                                            <h2 className="font-display text-base">
                                                AI description &amp;
                                                recommendation
                                            </h2>
                                            <p className="mt-1 text-[11px]">
                                                Unavailable in this demo.
                                            </p>
                                        </section>
                                        <nav
                                            aria-label="Reflection tools"
                                            className="grid grid-cols-4 gap-1 [@media(min-width:640px)_and_(max-height:520px)]:grid-cols-2"
                                        >
                                            {(
                                                [
                                                    {
                                                        id: 'answers',
                                                        label: 'Answers',
                                                        Icon: ClipboardList,
                                                    },
                                                    {
                                                        id: 'trends',
                                                        label: 'Trends',
                                                        Icon: TrendingUp,
                                                    },
                                                    {
                                                        id: 'compare',
                                                        label: 'Compare',
                                                        Icon: GitCompareArrows,
                                                    },
                                                    {
                                                        id: 'export',
                                                        label: 'Export',
                                                        Icon: Download,
                                                    },
                                                ] as const
                                            ).map(({ id, label, Icon }) => (
                                                <button
                                                    key={id}
                                                    className={
                                                        quiet +
                                                        ' gap-1 px-0 text-[11px] sm:text-xs'
                                                    }
                                                    onClick={() => setPanel(id)}
                                                >
                                                    <Icon className="size-4" />
                                                    {label}
                                                </button>
                                            ))}
                                        </nav>
                                    </div>
                                </div>
                            </div>
                            <div
                                data-reflection-actions
                                className="mx-auto flex w-full max-w-[1130px] shrink-0 items-center justify-end gap-2 border-t border-[#496b60] pt-2"
                            >
                                {isPreview ? (
                                    <>
                                        <Link
                                            className={quiet + ' mr-auto'}
                                            to={`/checkin?session=${encodeURIComponent(sessionId!)}`}
                                        >
                                            Review answers
                                        </Link>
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
                                    </>
                                ) : !record.sample ? (
                                    <>
                                        <button
                                            className={quiet + ' mr-auto'}
                                            onClick={() => setPanel('delete')}
                                        >
                                            Delete this week
                                        </button>
                                        <Link
                                            className={secondary}
                                            to={`/checkin?retake=${encodeURIComponent(record.id)}`}
                                        >
                                            Update this week
                                        </Link>
                                    </>
                                ) : (
                                    <button
                                        className={quiet}
                                        onClick={() => setPanel('details')}
                                    >
                                        About this example{' '}
                                        <Info className="size-4" />
                                    </button>
                                )}
                            </div>
                        </>
                    ) : (
                        <div className="m-auto grid max-w-lg justify-items-center text-center">
                            <SeatedMimu className="h-[min(24dvh,200px)] w-40" />
                            <h2 className="font-display text-3xl">
                                Room for your first week.
                            </h2>
                            <p className="mt-3 text-sm leading-relaxed">
                                Take a few minutes for your week, or see how
                                illustrative examples look in the clearing.
                            </p>
                            <div className="mt-4 flex flex-wrap justify-center gap-3">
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
                </main>
            </div>
            {error && panel !== 'delete' && (
                <Dialog
                    title="This action could not finish"
                    onClose={() => setError(null)}
                >
                    <Notice error={error} />
                </Dialog>
            )}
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
                            details: 'How this result was chosen',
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
                    ) : record && panel === 'details' ? (
                        <ResultDetails record={record} />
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
