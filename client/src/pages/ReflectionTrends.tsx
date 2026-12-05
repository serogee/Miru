import { Select } from '../components/ui/Select';
import { useId, useState, type PointerEvent } from 'react';
import type { Reflection } from '../../../shared/contracts';
import { orientedTScore } from '../../../shared/dimensions';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import {
    entryDateLabel,
    inputStyle,
    Notice,
    quiet,
} from '../components/ui/primitives';

export const trendSeries = [
    { id: 'rest', label: 'Rest', color: 'var(--trend-rest)' },
    { id: 'feelings', label: 'Feelings', color: 'var(--trend-feelings)' },
    { id: 'pressure', label: 'Pressure', color: 'var(--trend-pressure)' },
    { id: 'energy', label: 'Energy', color: 'var(--trend-energy)' },
    { id: 'movement', label: 'Movement', color: 'var(--trend-movement)' },
    {
        id: 'food-drinks',
        label: 'Food & drinks',
        color: 'var(--trend-food-drinks)',
    },
    { id: 'access', label: 'Access', color: 'var(--trend-access)' },
];

export function entryProvenance(record: Reflection) {
    return record.sample
        ? record.sampleEdited
            ? 'Edited sample'
            : 'Sample entry'
        : record.revision === 0
          ? 'Unsaved check-in'
          : 'Your check-in';
}

export const weekProvenance = entryProvenance;

export function trendEntries(items: Reflection[], current: Reflection) {
    const entries = new Map(items.map((record) => [record.entryDate, record]));
    entries.set(current.entryDate, current);
    return [...entries.values()].sort((a, b) =>
        a.entryDate.localeCompare(b.entryDate),
    );
}

export const trendWeeks = trendEntries;

export type TrendScale = 't-score' | 'percentage';

export type TrendEdge = {
    from: Reflection;
    to: Reflection;
    kind: 'solid' | 'gap';
    gapDays: number;
};

function metric(record: Reflection, id: string) {
    return (
        record.result.dimensions.find((d) => d.id === id) ||
        record.result.contextDimensions.find((d) => d.id === id)
    );
}

export function trendScale(record: Reflection, id: string): TrendScale | null {
    const value = metric(record, id);
    if (!value || !value.letter || value.hideScore) return null;
    if (typeof value.tScore === 'number') return 't-score';
    if (typeof value.percentage === 'number') return 'percentage';
    return null;
}

export function recordScale(record: Reflection): TrendScale {
    return record.result.dimensions.some((d) => typeof d.tScore === 'number')
        ? 't-score'
        : 'percentage';
}

export function trendValue(record: Reflection, id: string) {
    const value = metric(record, id);
    if (!value || !value.letter || value.hideScore) return null;
    if (typeof value.tScore === 'number') return value.tScore;
    return value.percentage;
}

/**
 * The value a trend line plots: T-scores turn so that up always points to the
 * dimension's high letter, while percentages plot as recorded.
 */
export function trendPlotValue(record: Reflection, id: string) {
    const value = trendValue(record, id);
    const point = metric(record, id);
    if (value === null || typeof point?.tScore !== 'number') return value;
    return point.orientation ? orientedTScore(value, point.orientation) : value;
}

function signature(record: Reflection, id: string) {
    const v = record.result.versions;
    const scale = trendScale(record, id) || 'none';
    return `${record.result.releaseId}/${scale}/${v.questionnaire}/${record.result.dimensions.some((d) => d.id === id) ? v.scoring : v.context || 'legacy'}/${record.sample ? 'sample' : 'user'}`;
}

/**
 * Connects consecutive compatible entries on a real date axis.
 * Steps <= 7 days render as solid segments; steps > 7 days render as dotted
 * gap segments because the days in between were never described.
 * Incompatible release/scale/provenance boundaries or unresolved values still
 * break the line completely.
 */
export function trendEdges(
    items: Reflection[],
    id: string,
    scale?: TrendScale,
): TrendEdge[] {
    const edges: TrendEdge[] = [];
    let previous: Reflection | undefined;
    for (const item of items) {
        const pointScale = trendScale(item, id);
        if (trendValue(item, id) === null || (scale && pointScale !== scale)) {
            previous = undefined;
            continue;
        }
        if (previous && signature(previous, id) === signature(item, id)) {
            const gapDays =
                (Date.parse(item.entryDate) - Date.parse(previous.entryDate)) /
                86_400_000;
            edges.push({
                from: previous,
                to: item,
                kind: gapDays > 7 ? 'gap' : 'solid',
                gapDays,
            });
        }
        previous = item;
    }
    return edges;
}

export function trendSegments(
    items: Reflection[],
    id: string,
    scale?: TrendScale,
) {
    const segments: Reflection[][] = [];
    let previous: Reflection | undefined;
    for (const item of items) {
        const pointScale = trendScale(item, id);
        if (trendValue(item, id) === null || (scale && pointScale !== scale)) {
            previous = undefined;
            continue;
        }
        const gap = previous
            ? (Date.parse(item.entryDate) - Date.parse(previous.entryDate)) /
              86_400_000
            : Infinity;
        if (
            !previous ||
            gap > 7 ||
            signature(previous, id) !== signature(item, id)
        )
            segments.push([]);
        segments.at(-1)!.push(item);
        previous = item;
    }
    return segments;
}

const CORE_SERIES_IDS = new Set(['rest', 'feelings', 'pressure', 'energy']);
const TSCORE_TICKS = [
    { t: 80, label: '+3 SD' },
    { t: 65, label: '+1.5 SD' },
    { t: 50, label: 'average' },
    { t: 35, label: '-1.5 SD' },
    { t: 20, label: '-3 SD' },
] as const;

export function ReflectionTrends({
    items,
    current,
    hasEarlier,
    loadEarlier,
    busy,
}: {
    items: Reflection[];
    current: Reflection;
    hasEarlier: boolean;
    loadEarlier: () => Promise<void>;
    busy: boolean;
}) {
    const entries = trendEntries(items, current);
    const hasTScore = entries.some((entry) =>
        trendSeries.some((s) => trendScale(entry, s.id) === 't-score'),
    );
    const hasPercentage = entries.some((entry) =>
        trendSeries.some((s) => trendScale(entry, s.id) === 'percentage'),
    );
    const [selectedScale, setSelectedScale] = useState<TrendScale>(() =>
        recordScale(current),
    );
    const activeScale: TrendScale =
        hasTScore && hasPercentage
            ? selectedScale
            : hasTScore
              ? 't-score'
              : 'percentage';
    const [hidden, setHidden] = useState(() =>
        trendSeries.slice(1).map((series) => series.id),
    );
    const [entryId, setEntryId] = useState(current.id);
    const labelId = useId(),
        descriptionId = useId();
    const selected = entries.find((e) => e.id === entryId) || entries.at(-1)!;
    const categories = trendSeries
        .filter((series) => {
            if (CORE_SERIES_IDS.has(series.id)) return true;
            if (activeScale === 't-score') return false;
            return entries.some((record) => {
                const point = metric(record, series.id);
                return point ? !point.hideScore : false;
            });
        })
        .map((series) => ({
            ...series,
            label:
                current.result.categories.find((c) => c.id === series.id)
                    ?.label || series.label,
        }));
    const visible = categories.filter((s) => !hidden.includes(s.id));
    const first = Date.parse(entries[0].entryDate),
        last = Date.parse(entries.at(-1)!.entryDate);
    const x = (record: Reflection) =>
        last === first
            ? 300
            : ((Date.parse(record.entryDate) - first) / (last - first)) * 600;
    const yForT = (value: number) =>
        240 - ((Math.max(20, Math.min(80, value)) - 20) / 60) * 240;
    const y = (record: Reflection, id: string) => {
        const value = trendPlotValue(record, id)!;
        return activeScale === 't-score' ? yForT(value) : 240 - value * 2.4;
    };
    const matchesScale = (record: Reflection, id: string) =>
        trendValue(record, id) !== null &&
        trendScale(record, id) === activeScale;
    const formatValue = (record: Reflection, id: string) => {
        const point = metric(record, id);
        if (!point || !point.letter || point.hideScore) return null;
        if (activeScale === 't-score') {
            if (typeof point.tScore !== 'number') return null;
            const se =
                typeof point.standardError === 'number'
                    ? ` (± ${Math.round(point.standardError)} SE)`
                    : '';
            return `T ${Math.round(point.tScore)}${se} | ${point.letter}`;
        }
        if (typeof point.tScore === 'number') return null;
        if (typeof point.percentage !== 'number') return null;
        return `${point.percentage}% (${point.letter})`;
    };
    const toggle = (id: string) =>
        setHidden((list) =>
            list.includes(id) ? list.filter((i) => i !== id) : [...list, id],
        );
    const hover = (event: PointerEvent<SVGSVGElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        if (!box.width) return;
        const targetX = ((event.clientX - box.left) / box.width) * 612 - 6;
        const nearest = entries.reduce((best, candidate) =>
            Math.abs(x(candidate) - targetX) < Math.abs(x(best) - targetX)
                ? candidate
                : best,
        );
        setEntryId(nearest.id);
    };
    const hasSamples = entries.some((record) => record.sample),
        hasSaved = entries.some((record) => !record.sample);
    const hasGapEdge = visible.some((series) =>
        trendEdges(entries, series.id, activeScale).some(
            (edge) => edge.kind === 'gap',
        ),
    );
    return (
        <div className="grid gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs leading-relaxed">
                    {activeScale === 't-score'
                        ? 'Values are PROMIS T-scores (average 50, SD 10) from your check-ins. Up means more rested, more positive, calmer, or more energized.'
                        : 'Values come from the percentages recorded on each check-in.'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                    {hasTScore && hasPercentage && (
                        <div
                            role="group"
                            aria-label="Trend scale"
                            className="inline-flex rounded border border-paper-input bg-paper-raised p-0.5 text-xs"
                        >
                            <button
                                type="button"
                                aria-pressed={activeScale === 't-score'}
                                className={`min-h-9 cursor-pointer rounded px-2.5 py-1 font-medium ${activeScale === 't-score' ? 'bg-paper-primary text-paper-primary-ink' : 'text-paper-ink'}`}
                                onClick={() => setSelectedScale('t-score')}
                            >
                                T-scores
                            </button>
                            <button
                                type="button"
                                aria-pressed={activeScale === 'percentage'}
                                className={`min-h-9 cursor-pointer rounded px-2.5 py-1 font-medium ${activeScale === 'percentage' ? 'bg-paper-primary text-paper-primary-ink' : 'text-paper-ink'}`}
                                onClick={() => setSelectedScale('percentage')}
                            >
                                Percentages
                            </button>
                        </div>
                    )}
                    {hasEarlier && (
                        <button
                            className={quiet}
                            disabled={busy}
                            onClick={() => void loadEarlier()}
                        >
                            {busy
                                ? 'Loading earlier entries…'
                                : 'Load earlier entries'}
                        </button>
                    )}
                </div>
            </div>
            <div
                role="group"
                aria-label="Trend categories"
                className="flex flex-wrap gap-2"
            >
                {categories.map((series) => {
                    const active = !hidden.includes(series.id);
                    return (
                        <button
                            key={series.id}
                            type="button"
                            aria-pressed={active}
                            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded border px-3 py-1 text-xs font-medium ${active ? 'border-paper-accent-ink bg-paper-accent text-paper-ink' : 'border-paper-border opacity-65'}`}
                            onClick={() => toggle(series.id)}
                        >
                            <span
                                aria-hidden="true"
                                className="size-2.5 rounded-full"
                                style={{ backgroundColor: series.color }}
                            />
                            <CategoryIcon id={series.id} className="size-4" />
                            {series.label}
                        </button>
                    );
                })}
            </div>
            <figure
                aria-labelledby={labelId}
                aria-describedby={descriptionId}
                className="rounded border border-paper-border bg-paper p-4"
            >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <figcaption id={labelId} className="font-semibold">
                        {activeScale === 't-score'
                            ? 'PROMIS T-scores by date'
                            : 'Category percentages by date'}
                    </figcaption>
                    <span className="flex flex-wrap gap-3">
                        {hasSaved && (
                            <span className="inline-flex items-center gap-1.5">
                                <span
                                    aria-hidden="true"
                                    className="size-2.5 rounded-full bg-forest"
                                />
                                Your check-ins
                            </span>
                        )}
                        {hasSamples && (
                            <span className="inline-flex items-center gap-1.5">
                                <span
                                    aria-hidden="true"
                                    className="size-2.5 rounded-full border-2 border-paper-accent-ink bg-paper"
                                />
                                Sample entries
                            </span>
                        )}
                        {hasGapEdge && (
                            <span className="inline-flex items-center gap-1.5">
                                <span
                                    aria-hidden="true"
                                    className="inline-block w-4 border-t-2 border-dotted border-forest/60"
                                />
                                &gt; 7 days apart
                            </span>
                        )}
                    </span>
                </div>
                <div
                    className={`relative ${activeScale === 't-score' ? 'pl-14' : 'pl-10'}`}
                >
                    {activeScale === 't-score' ? (
                        <div
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 w-12 text-right text-[10px] tabular-nums"
                        >
                            {TSCORE_TICKS.map((tick) => (
                                <span
                                    key={tick.t}
                                    className={`absolute right-0 -translate-y-1/2 whitespace-nowrap ${tick.t === 50 ? 'font-semibold' : ''}`}
                                    style={{
                                        top: `${((80 - tick.t) / 60) * 100}%`,
                                    }}
                                >
                                    {tick.label}
                                </span>
                            ))}
                        </div>
                    ) : (
                        <div
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 flex w-9 flex-col justify-between py-1 text-right text-[10px] tabular-nums"
                        >
                            {[100, 75, 50, 25, 0].map((value) => (
                                <span key={value}>{value}%</span>
                            ))}
                        </div>
                    )}
                    <svg
                        viewBox="-6 -6 612 252"
                        preserveAspectRatio="none"
                        className="block h-[240px] w-full overflow-visible sm:h-[280px]"
                        role="img"
                        aria-label={`${visible.length ? visible.map((series) => series.label).join(', ') + ' by date.' : 'No categories selected.'} Exact values are available in the date selector and data table.`}
                        onPointerMove={hover}
                        onPointerDown={hover}
                    >
                        {activeScale === 't-score'
                            ? TSCORE_TICKS.map(({ t: tick }) => {
                                  const pos = yForT(tick);
                                  return (
                                      <line
                                          key={tick}
                                          x1={0}
                                          x2={600}
                                          y1={pos}
                                          y2={pos}
                                          stroke={
                                              tick === 50
                                                  ? '#73866a'
                                                  : '#bcc9a6'
                                          }
                                          strokeWidth={1}
                                          strokeDasharray={
                                              tick === 50 ? '4 4' : undefined
                                          }
                                          vectorEffect="non-scaling-stroke"
                                      />
                                  );
                              })
                            : [0, 60, 120, 180, 240].map((value) => (
                                  <line
                                      key={value}
                                      x1={0}
                                      x2={600}
                                      y1={value}
                                      y2={value}
                                      stroke="#bcc9a6"
                                      strokeWidth={1}
                                      vectorEffect="non-scaling-stroke"
                                  />
                              ))}
                        <line
                            x1={x(selected)}
                            x2={x(selected)}
                            y1={0}
                            y2={240}
                            stroke="#73866a"
                            strokeWidth={1}
                            strokeDasharray="3 4"
                            vectorEffect="non-scaling-stroke"
                        />
                        {visible.map((series) => (
                            <g
                                key={series.id}
                                data-trend-series={series.id}
                                fill="none"
                                style={{ stroke: series.color }}
                                strokeWidth={2}
                            >
                                {trendEdges(
                                    entries,
                                    series.id,
                                    activeScale,
                                ).map((edge, i) => (
                                    <path
                                        key={i}
                                        data-trend-segment={edge.kind}
                                        d={`M${x(edge.from)},${y(edge.from, series.id)} L${x(edge.to)},${y(edge.to, series.id)}`}
                                        strokeDasharray={
                                            edge.kind === 'gap'
                                                ? '3 4'
                                                : undefined
                                        }
                                        strokeOpacity={
                                            edge.kind === 'gap' ? 0.45 : 1
                                        }
                                        vectorEffect="non-scaling-stroke"
                                    />
                                ))}
                                {entries
                                    .filter((record) =>
                                        matchesScale(record, series.id),
                                    )
                                    .map((record) => (
                                        <circle
                                            key={record.id}
                                            cx={x(record)}
                                            cy={y(record, series.id)}
                                            r={
                                                record.id === selected.id
                                                    ? 4.5
                                                    : 3
                                            }
                                            style={{
                                                fill: record.sample
                                                    ? 'var(--surface-paper)'
                                                    : series.color,
                                            }}
                                            vectorEffect="non-scaling-stroke"
                                        >
                                            <title>
                                                {`${series.label}: ${activeScale === 't-score' ? `T ${Math.round(trendValue(record, series.id)!)}` : `${trendValue(record, series.id)}%`} | ${entryDateLabel(record.entryDate)} | ${entryProvenance(record)}`}
                                            </title>
                                        </circle>
                                    ))}
                            </g>
                        ))}
                    </svg>
                    <div
                        aria-hidden="true"
                        className="mt-2 flex justify-between gap-3 text-[10px]"
                    >
                        <span>{shortDate(entries[0].entryDate)}</span>
                        {entries.length > 1 && (
                            <span>{shortDate(entries.at(-1)!.entryDate)}</span>
                        )}
                    </div>
                </div>
                <p id={descriptionId} className="mt-3 text-xs leading-relaxed">
                    Points are plotted on their check-in dates. Dotted lines
                    connect entries more than 7 days apart, where the days in
                    between were not recorded. Lines break across assessment
                    changes or between sample and saved entries.
                </p>
            </figure>
            {!visible.length && (
                <Notice>Choose a category above to show its line.</Notice>
            )}
            {entries.length === 1 && (
                <Notice>
                    Complete another check-in on a different day to see changes
                    over time.
                </Notice>
            )}
            <section
                className="rounded border border-paper-border p-4"
                aria-label="Selected entry values"
            >
                <label className="grid gap-2 text-sm">
                    Date
                    <Select
                        className={inputStyle}
                        value={selected.id}
                        onChange={(event) => setEntryId(event.target.value)}
                    >
                        {entries.map((record) => (
                            <option key={record.id} value={record.id}>
                                {entryDateLabel(record.entryDate)} |{' '}
                                {entryProvenance(record)}
                            </option>
                        ))}
                    </Select>
                </label>
                <p className="mb-3 mt-3 text-xs">
                    {entryProvenance(selected)} |{' '}
                    {selected.result.weeklyCode ||
                        selected.result.code ||
                        'Form unresolved'}
                </p>
                <dl className="grid gap-3 sm:grid-cols-2">
                    {visible.map((series) => {
                        const formatted = formatValue(selected, series.id);
                        return (
                            <div
                                key={series.id}
                                className="flex items-start gap-2 text-xs"
                            >
                                <CategoryIcon
                                    id={series.id}
                                    className="size-4"
                                />
                                <div>
                                    <dt className="font-semibold">
                                        {series.label}
                                    </dt>
                                    <dd>
                                        {formatted ??
                                            'Not recorded on this scale or not enough answers'}
                                    </dd>
                                </div>
                            </div>
                        );
                    })}
                </dl>
            </section>
            <details className="border-t border-paper-border pt-2">
                <summary className="min-h-11 cursor-pointer py-3 text-sm hover:underline">
                    View data table
                </summary>
                <div className="overflow-x-auto">
                    <table
                        className={
                            'w-full text-left text-xs' +
                            (visible.length > 1 ? ' min-w-[560px]' : '')
                        }
                    >
                        <caption className="sr-only">
                            {activeScale === 't-score'
                                ? 'Category T-scores and recorded letters by date'
                                : 'Category percentages and recorded letters by date'}
                        </caption>
                        <thead>
                            <tr>
                                <th className="p-2">Date</th>
                                {visible.map((series) => (
                                    <th key={series.id} className="p-2">
                                        {series.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {entries.map((record) => (
                                <tr
                                    key={record.id}
                                    className="border-t border-paper-border"
                                >
                                    <th className="p-2 font-normal">
                                        {entryDateLabel(record.entryDate)}
                                        <span className="mt-1 block">
                                            {entryProvenance(record)}
                                        </span>
                                    </th>
                                    {visible.map((series) => (
                                        <td
                                            key={series.id}
                                            className="p-2 tabular-nums"
                                        >
                                            {formatValue(record, series.id) ??
                                                'Not recorded'}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </div>
    );
}

export const WeeklyTrends = ReflectionTrends;

function shortDate(value: string) {
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(value + 'T00:00:00Z'));
}
