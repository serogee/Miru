import { Select } from '../components/ui/Select';
import { useId, useState, type PointerEvent } from 'react';
import type { Reflection } from '../../../shared/contracts';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import {
    inputStyle,
    Notice,
    quiet,
    weekLabel,
} from '../components/ui/primitives';

export const trendSeries = [
    { id: 'rest', label: 'Rest', color: '#21634A' },
    { id: 'feelings', label: 'Feelings', color: '#356A8A' },
    { id: 'pressure', label: 'Pressure', color: '#9A4E3C' },
    { id: 'energy', label: 'Energy', color: '#806A18' },
    { id: 'movement', label: 'Movement', color: '#2F7773' },
    { id: 'food-drinks', label: 'Food & drinks', color: '#76527D' },
    { id: 'access', label: 'Access', color: '#4F6470' },
];
export function weekProvenance(record: Reflection) {
    return record.sample
        ? record.sampleEdited
            ? 'Edited sample week'
            : 'Sample week'
        : record.revision === 0
          ? 'Unsaved check-in'
          : 'Your check-in';
}
export function trendWeeks(items: Reflection[], current: Reflection) {
    const weeks = new Map(items.map((record) => [record.weekStart, record]));
    weeks.set(current.weekStart, current);
    return [...weeks.values()].sort((a, b) =>
        a.weekStart.localeCompare(b.weekStart),
    );
}
function metric(record: Reflection, id: string) {
    return (
        record.result.dimensions.find((d) => d.id === id) ||
        record.result.contextDimensions.find((d) => d.id === id)
    );
}
export function trendValue(record: Reflection, id: string) {
    const value = metric(record, id);
    return value?.letter ? value.percentage : null;
}
function signature(record: Reflection, id: string) {
    const v = record.result.versions;
    return `${v.questionnaire}/${record.result.dimensions.some((d) => d.id === id) ? v.scoring : v.context || 'legacy'}/${record.sample ? 'sample' : 'user'}`;
}
export function trendSegments(items: Reflection[], id: string) {
    const segments: Reflection[][] = [];
    let previous: Reflection | undefined;
    for (const item of items) {
        if (trendValue(item, id) === null) {
            previous = undefined;
            continue;
        }
        const gap = previous
            ? (Date.parse(item.weekStart) - Date.parse(previous.weekStart)) /
              86400000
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

export function WeeklyTrends({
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
    const weeks = trendWeeks(items, current);
    const [hidden, setHidden] = useState(() =>
        trendSeries.slice(1).map((series) => series.id),
    );
    const [weekId, setWeekId] = useState(current.id);
    const labelId = useId(),
        descriptionId = useId();
    const selected = weeks.find((w) => w.id === weekId) || weeks.at(-1)!;
    const categories = trendSeries.map((series) => ({
        ...series,
        label:
            current.result.categories.find((c) => c.id === series.id)?.label ||
            series.label,
    }));
    const visible = categories.filter((s) => !hidden.includes(s.id));
    const first = Date.parse(weeks[0].weekStart),
        last = Date.parse(weeks.at(-1)!.weekStart);
    const x = (record: Reflection) =>
        last === first
            ? 300
            : ((Date.parse(record.weekStart) - first) / (last - first)) * 600;
    const y = (record: Reflection, id: string) =>
        240 - trendValue(record, id)! * 2.4;
    const hover = (event: PointerEvent<SVGSVGElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        const target = ((event.clientX - box.left) / box.width) * 612 - 6;
        const closest = weeks.reduce(
            (best, record) =>
                Math.abs(x(record) - target) < Math.abs(x(best) - target)
                    ? record
                    : best,
            weeks[0],
        );
        if (closest.id !== selected.id) setWeekId(closest.id);
    };
    const shortDate = (value: string) =>
        new Intl.DateTimeFormat('en-PH', {
            month: 'short',
            day: 'numeric',
            timeZone: 'UTC',
        }).format(new Date(value + 'T00:00:00Z'));
    return (
        <div className="grid gap-5">
            <div>
                <p className="text-sm leading-relaxed">
                    Start with Rest, then select other categories to compare
                    across your loaded weeks. Percentages describe responses.
                    Higher Pressure reflects more reported pressure.
                </p>
                {weeks.some((w) => w.sample) && (
                    <p className="mt-2 text-xs leading-relaxed">
                        This test account includes sample weeks. Outlined points
                        are samples; filled points are your check-ins.
                    </p>
                )}
            </div>
            <div
                role="group"
                aria-label="Trend categories"
                className="grid grid-cols-2 gap-1 sm:grid-cols-4"
            >
                {categories.map((series) => (
                    <button
                        key={series.id}
                        aria-pressed={!hidden.includes(series.id)}
                        className={
                            quiet +
                            ' justify-start rounded border px-2 text-left ' +
                            (hidden.includes(series.id)
                                ? 'border-transparent'
                                : 'border-[#73866a] bg-[#e7ecd8]')
                        }
                        onClick={() =>
                            setHidden((old) =>
                                old.includes(series.id)
                                    ? old.filter((id) => id !== series.id)
                                    : [...old, series.id],
                            )
                        }
                    >
                        <span
                            aria-hidden="true"
                            className="h-0.5 w-5 shrink-0"
                            style={{ backgroundColor: series.color }}
                        />
                        <span>{series.label}</span>
                    </button>
                ))}
            </div>
            <figure
                aria-labelledby={labelId}
                aria-describedby={descriptionId}
                className="min-w-0"
            >
                <figcaption id={labelId} className="mb-3 text-sm font-semibold">
                    Weekly response trends
                </figcaption>
                <div className="relative pl-9">
                    <div
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 flex w-8 flex-col justify-between py-1 text-right text-[10px] tabular-nums"
                    >
                        {[100, 75, 50, 25, 0].map((value) => (
                            <span key={value}>{value}%</span>
                        ))}
                    </div>
                    <svg
                        viewBox="-6 -6 612 252"
                        preserveAspectRatio="none"
                        className="block h-[240px] w-full overflow-visible sm:h-[280px]"
                        role="img"
                        aria-label={`${visible.length ? visible.map((series) => series.label).join(', ') + ' by week.' : 'No categories selected.'} Exact values are available in the week selector and data table.`}
                        onPointerMove={hover}
                        onPointerDown={hover}
                    >
                        {[0, 60, 120, 180, 240].map((value) => (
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
                                stroke={series.color}
                                strokeWidth={2}
                            >
                                {trendSegments(weeks, series.id).map(
                                    (segment, i) => (
                                        <path
                                            key={i}
                                            d={segment
                                                .map(
                                                    (record, j) =>
                                                        `${j ? 'L' : 'M'}${x(record)},${y(record, series.id)}`,
                                                )
                                                .join(' ')}
                                            vectorEffect="non-scaling-stroke"
                                        />
                                    ),
                                )}
                                {weeks
                                    .filter(
                                        (record) =>
                                            trendValue(record, series.id) !==
                                            null,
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
                                            fill={
                                                record.sample
                                                    ? '#f4f3df'
                                                    : series.color
                                            }
                                            vectorEffect="non-scaling-stroke"
                                        >
                                            <title>
                                                {`${series.label}: ${trendValue(record, series.id)}% | ${weekLabel(record.weekStart, record.weekEnd)} | ${weekProvenance(record)}`}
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
                        <span>{shortDate(weeks[0].weekStart)}</span>
                        {weeks.length > 1 && (
                            <span>{shortDate(weeks.at(-1)!.weekStart)}</span>
                        )}
                    </div>
                </div>
                <p id={descriptionId} className="mt-3 text-xs leading-relaxed">
                    Lines stop at missing weeks, unresolved values, assessment
                    changes and the boundary between sample and user-created
                    weeks.
                </p>
            </figure>
            {!visible.length && (
                <Notice>Choose a category above to show its line.</Notice>
            )}
            {weeks.length === 1 && (
                <Notice>Complete another week to see changes over time.</Notice>
            )}
            <section
                className="rounded border border-[#a7b98f] p-4"
                aria-label="Selected week values"
            >
                <label className="grid gap-2 text-sm">
                    Week
                    <Select
                        className={inputStyle}
                        value={selected.id}
                        onChange={(event) => setWeekId(event.target.value)}
                    >
                        {weeks.map((record) => (
                            <option key={record.id} value={record.id}>
                                {weekLabel(record.weekStart, record.weekEnd)} |{' '}
                                {weekProvenance(record)}
                            </option>
                        ))}
                    </Select>
                </label>
                <p className="mb-3 mt-3 text-xs">
                    {weekProvenance(selected)} |{' '}
                    {selected.result.weeklyCode ||
                        selected.result.code ||
                        'Form unresolved'}
                </p>
                <dl className="grid gap-3 sm:grid-cols-2">
                    {visible.map((series) => {
                        const point = metric(selected, series.id);
                        const value = trendValue(selected, series.id);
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
                                        {value === null
                                            ? 'Not recorded or not enough answers'
                                            : `${value}% | ${point?.letter}`}
                                        {point &&
                                        'meaning' in point &&
                                        point.meaning
                                            ? ` | ${point.meaning}`
                                            : ''}
                                    </dd>
                                </div>
                            </div>
                        );
                    })}
                </dl>
            </section>
            <details className="border-t border-[#b6c59b] pt-2">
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
                            Weekly category percentages and recorded letters
                        </caption>
                        <thead>
                            <tr>
                                <th className="p-2">Week</th>
                                {visible.map((series) => (
                                    <th key={series.id} className="p-2">
                                        {series.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {weeks.map((record) => (
                                <tr
                                    key={record.id}
                                    className="border-t border-[#b6c59b]"
                                >
                                    <th className="p-2 font-normal">
                                        {weekLabel(
                                            record.weekStart,
                                            record.weekEnd,
                                        )}
                                        <span className="mt-1 block">
                                            {weekProvenance(record)}
                                        </span>
                                    </th>
                                    {visible.map((series) => (
                                        <td
                                            key={series.id}
                                            className="p-2 tabular-nums"
                                        >
                                            {trendValue(record, series.id) ===
                                            null
                                                ? 'Unresolved'
                                                : `${trendValue(record, series.id)}% | ${metric(record, series.id)?.letter}`}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
            {hasEarlier && (
                <button
                    className={quiet + ' justify-self-end'}
                    disabled={busy}
                    onClick={() => void loadEarlier()}
                >
                    {busy ? 'Loading earlier weeks…' : 'Load earlier weeks'}
                </button>
            )}
        </div>
    );
}
