import { Link } from 'react-router';
import {
    ClipboardList,
    Download,
    GitCompareArrows,
    Info,
    TrendingUp,
} from 'lucide-react';
import type { Reflection } from '../../../shared/contracts';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import {
    Portrait,
    primary,
    quiet,
    secondary,
    weekLabel,
} from '../components/ui/primitives';
import { weeklyCodeLabel } from './DashboardPanels';
import { weekProvenance } from './WeeklyTrends';
import clearing from '../assets/images/home/clearing-base-wide.webp';

type Tool = 'answers' | 'trends' | 'compare' | 'export' | 'details' | 'delete';
type Props = {
    record: Reflection;
    preview: boolean;
    signedIn: boolean;
    sessionId: string | null;
    busy: boolean;
    buildChanged: boolean;
    save: () => Promise<void>;
    open: (tool: Tool) => void;
};

function Identity({ record, open }: { record: Reflection; open: () => void }) {
    return (
        <div className="relative pr-9" data-result-identity>
            <h2 className="font-display text-[clamp(22px,2.5vw,30px)] leading-tight tracking-[-.04em]">
                {record.result.name}
            </h2>
            <p
                className="mt-1 text-[11px] font-semibold"
                aria-label="Weekly code"
            >
                {weeklyCodeLabel(record.result)}
                {!record.result.contextCode && (
                    <span className="font-normal"> | Context not recorded</span>
                )}
            </p>
            <button
                className="absolute -right-2 -top-2 grid size-11 cursor-pointer place-items-center rounded hover:bg-current/10"
                aria-label={
                    record.sample ? 'About this example' : 'About this result'
                }
                onClick={open}
            >
                <Info className="size-5" aria-hidden="true" />
            </button>
        </div>
    );
}

export function ReflectionOverview({
    record,
    preview,
    signedIn,
    sessionId,
    busy,
    buildChanged,
    save,
    open,
}: Props) {
    const groups = [
        { label: 'Form', values: record.result.dimensions },
        {
            label: 'Context',
            values: record.result.categories.filter(
                (d) => !record.result.dimensions.some((f) => f.id === d.id),
            ),
        },
    ];
    return (
        <div className="mx-auto flex min-h-0 w-full max-w-[1130px] flex-1 flex-col gap-2">
            <header className="flex shrink-0 items-center justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[10px] text-[#c4d7c7] sm:text-[11px]">
                        {weekLabel(record.weekStart, record.weekEnd)}
                    </p>
                    <h1 className="mt-1 whitespace-nowrap font-display text-[clamp(20px,3vw,40px)] leading-tight tracking-[-.04em] [@media(min-width:640px)_and_(max-height:520px)]:sr-only">
                        Your little clearing.
                    </h1>
                    <div className="mt-1 hidden [@media(min-width:640px)_and_(max-height:520px)]:block [&_h2]:inline [&_h2]:text-xl [&_p]:ml-3 [&_p]:inline">
                        <Identity
                            record={record}
                            open={() => open('details')}
                        />
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                    <Portrait
                        artwork={record.result.artwork}
                        priority
                        interactive={false}
                        className="h-11 w-9 object-bottom sm:hidden"
                    />
                    <p className="max-w-14 text-right text-[10px] sm:max-w-28 sm:text-[11px]">
                        {preview
                            ? 'Unsaved result'
                            : record.sample
                              ? weekProvenance(record)
                              : `Saved | revision ${record.revision}`}
                        {buildChanged && (
                            <span className="mt-1 block">Build updated</span>
                        )}
                    </p>
                </div>
            </header>
            <div className="grid min-h-0 flex-1 items-center gap-2 sm:grid-cols-[1fr_1.1fr] sm:gap-4 [@media(min-width:640px)_and_(max-height:520px)]:grid-cols-[.8fr_1.2fr] [@media(min-width:640px)_and_(max-height:520px)]:grid-rows-[minmax(0,1fr)_auto] [@media(min-width:640px)_and_(max-height:520px)]:gap-2">
                <div
                    data-clearing-scene
                    className="relative isolate hidden h-full min-h-0 overflow-hidden [--ground-line:8%] sm:block"
                >
                    <img
                        src={clearing}
                        alt=""
                        width={2112}
                        height={745}
                        className="pointer-events-none absolute -bottom-1 -left-[55%] -z-10 h-auto w-[210%] max-w-none [image-rendering:pixelated]"
                    />
                    <span
                        data-ground-shadow
                        aria-hidden="true"
                        className="absolute bottom-[calc(var(--ground-line)+4px)] left-1/2 h-3 w-[34%] max-w-[105px] -translate-x-1/2 rounded-[50%] bg-[#05272c]/50 blur-[4px]"
                    />
                    <Portrait
                        artwork={record.result.artwork}
                        priority
                        className="absolute bottom-[var(--ground-line)] left-1/2 h-[min(72%,370px)] w-[min(64%,255px)] -translate-x-1/2 object-bottom"
                    />
                </div>
                <div className="flex min-h-0 flex-col justify-center gap-2 [@media(min-width:640px)_and_(max-height:520px)]:contents">
                    <section
                        aria-label="Overview statistics"
                        className="rounded-[7px] border border-[#b6c59b] bg-cream p-3 text-ink sm:p-4 lg:p-5 [@media(max-height:650px)]:p-3 [@media(min-width:640px)_and_(max-height:520px)]:p-2"
                    >
                        <div className="mb-3 [@media(min-width:640px)_and_(max-height:520px)]:hidden">
                            <Identity
                                record={record}
                                open={() => open('details')}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3 sm:gap-5">
                            {groups.map((group) => (
                                <section
                                    key={group.label}
                                    aria-label={group.label + ' statistics'}
                                >
                                    <h3 className="mb-1 border-b border-[#bac6a4] pb-1 text-[10px] font-semibold uppercase tracking-wider">
                                        {group.label}
                                    </h3>
                                    <dl className="grid">
                                        {group.values.map((d) => (
                                            <div
                                                key={d.id}
                                                data-stat-row
                                                className="grid min-h-6 grid-cols-[16px_1fr_auto] items-center gap-1 text-[11px] sm:text-xs [@media(max-height:650px)]:min-h-[22px]"
                                            >
                                                <CategoryIcon
                                                    id={d.id}
                                                    className="size-4"
                                                />
                                                <dt className="leading-tight">
                                                    {d.label}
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
                                                    {d.percentage === null
                                                        ? '?'
                                                        : `${Math.round(d.percentage)}%`}
                                                </dd>
                                            </div>
                                        ))}
                                    </dl>
                                </section>
                            ))}
                        </div>
                    </section>
                    <div className="grid gap-1 [@media(min-width:640px)_and_(max-height:520px)]:col-span-2 [@media(min-width:640px)_and_(max-height:520px)]:grid-cols-[1fr_1.4fr] [@media(min-width:640px)_and_(max-height:520px)]:items-center [@media(min-width:640px)_and_(max-height:520px)]:gap-4">
                        <section
                            aria-label="AI features"
                            className="rounded-[7px] border border-[#b6c59b] bg-cream px-3 py-2 text-ink"
                        >
                            <h2 className="font-display text-base [@media(min-width:640px)_and_(max-height:520px)]:text-sm">
                                AI description &amp; recommendation
                            </h2>
                            <p className="mt-1 text-[11px]">
                                Unavailable in this demo.
                            </p>
                        </section>
                        <nav
                            aria-label="Reflection tools"
                            className="grid grid-cols-4 gap-1"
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
                                    onClick={() => open(id)}
                                >
                                    <Icon
                                        className="size-4"
                                        aria-hidden="true"
                                    />
                                    {label}
                                </button>
                            ))}
                        </nav>
                    </div>
                </div>
            </div>
            <footer
                data-reflection-actions
                className="flex shrink-0 items-center justify-end gap-2 border-t border-[#496b60] pt-2"
            >
                {preview ? (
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
                                : signedIn
                                  ? 'Save this check-in'
                                  : 'Log in to save'}
                        </button>
                    </>
                ) : (
                    <>
                        <button
                            className={quiet + ' mr-auto'}
                            onClick={() => open('delete')}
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
                )}
            </footer>
        </div>
    );
}
