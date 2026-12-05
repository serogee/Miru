import { useMemo, useRef, useState } from 'react';
import {
    PULSE_DIMENSIONS,
    type PulseDimensionId,
    type PulseReleaseKind,
    type PulseWave,
    type PulseWavePoint,
    type PulseWaveWindow,
} from '../../../../shared/pulse';

const TRAIT_COLORS: Record<PulseDimensionId, string> = {
    rest: 'var(--trend-rest)',
    feelings: 'var(--trend-feelings)',
    pressure: 'var(--trend-pressure)',
    energy: 'var(--trend-energy)',
};

const W = 720;
const H = 260;
const PAD = { top: 20, right: 20, bottom: 34, left: 44 };
const Y_MIN = 30;
const Y_MAX = 70;

function shortDate(iso: string): string {
    const d = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
    }).format(d);
}

function buildSmoothPath(coords: Array<{ x: number; y: number }>): string {
    if (coords.length === 0) return '';
    if (coords.length === 1) return `M ${coords[0]!.x} ${coords[0]!.y}`;
    let d = `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
        const p0 = coords[Math.max(0, i - 1)]!;
        const p1 = coords[i]!;
        const p2 = coords[i + 1]!;
        const p3 = coords[Math.min(coords.length - 1, i + 2)]!;
        const cp1x = p1.x + (p2.x - p0.x) / 6;
        const cp1y = p1.y + (p2.y - p0.y) / 6;
        const cp2x = p2.x - (p3.x - p1.x) / 6;
        const cp2y = p2.y - (p3.y - p1.y) / 6;
        d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
}

export function PulseWeatherWave({
    wave,
    windowChoice,
    releaseChoice,
    onWindowChange,
    onReleaseChange,
}: {
    wave: PulseWave;
    windowChoice: PulseWaveWindow;
    releaseChoice: PulseReleaseKind;
    onWindowChange: (next: PulseWaveWindow) => void;
    onReleaseChange: (next: PulseReleaseKind) => void;
}) {
    const [visibleTraits, setVisibleTraits] = useState<
        Record<PulseDimensionId, boolean>
    >({
        rest: true,
        feelings: true,
        pressure: true,
        energy: true,
    });
    const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
    const [hoverPos, setHoverPos] = useState<{
        x: number;
        y: number;
        flipBelow: boolean;
    } | null>(null);
    const chartRef = useRef<HTMLDivElement>(null);

    const plotW = W - PAD.left - PAD.right;
    const plotH = H - PAD.top - PAD.bottom;

    const xAt = (idx: number, len: number) =>
        len <= 1 ? PAD.left + plotW / 2 : PAD.left + (idx / (len - 1)) * plotW;
    const yAt = (t: number) => {
        const clamped = Math.max(Y_MIN, Math.min(Y_MAX, t));
        return PAD.top + ((Y_MAX - clamped) / (Y_MAX - Y_MIN)) * plotH;
    };

    const points = wave.points;
    const hoveredPoint: PulseWavePoint | null =
        selectedIdx !== null && selectedIdx < points.length
            ? points[selectedIdx]!
            : null;

    function updateHoverPosition(clientX: number, clientY: number) {
        const container = chartRef.current;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        const pad = 120;
        const x = Math.max(
            Math.min(pad, rect.width / 2),
            Math.min(
                rect.width - Math.min(pad, rect.width / 2),
                clientX - rect.left,
            ),
        );
        const y = Math.max(8, Math.min(rect.height - 8, clientY - rect.top));
        setHoverPos({ x, y, flipBelow: y < 96 });
    }

    const seriesPaths = useMemo(() => {
        return PULSE_DIMENSIONS.map((dim) => {
            const segments: Array<Array<{ x: number; y: number }>> = [];
            let current: Array<{ x: number; y: number }> = [];
            points.forEach((pt, idx) => {
                const value = pt[dim.id];
                if (typeof value === 'number') {
                    current.push({
                        x: xAt(idx, points.length),
                        y: yAt(value),
                    });
                } else if (current.length > 0) {
                    segments.push(current);
                    current = [];
                }
            });
            if (current.length > 0) segments.push(current);
            return {
                dim,
                segments: segments.map(buildSmoothPath).filter(Boolean),
            };
        });
    }, [points]);

    const tickIndices = useMemo(() => {
        if (points.length === 0) return [];
        if (points.length <= 5) return points.map((_, i) => i);
        const step = Math.max(1, Math.floor((points.length - 1) / 4));
        const out: number[] = [];
        for (let i = 0; i < points.length; i += step) out.push(i);
        if (out.at(-1) !== points.length - 1) out.push(points.length - 1);
        return out;
    }, [points]);

    function toggleTrait(id: PulseDimensionId) {
        setVisibleTraits((prev) => {
            const activeCount = Object.values(prev).filter(Boolean).length;
            if (prev[id] && activeCount <= 1) return prev;
            return { ...prev, [id]: !prev[id] };
        });
    }

    return (
        <section
            aria-labelledby="pulse-wave-heading"
            data-pulse-weather-wave
            className="rounded-xl border border-paper-border bg-paper p-5 text-paper-ink shadow-sm sm:p-7"
        >
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <h2
                        id="pulse-wave-heading"
                        className="font-display text-2xl font-normal tracking-[-0.03em]"
                    >
                        Clearing Weather Wave
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-paper-muted">
                        Rolling {wave.smoothingDays}-day median PROMIS T-scores
                        (higher points toward Rested, Positive, Calm, and
                        Energized; T 50 is the reference midpoint).
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div
                        role="group"
                        aria-label="Age norm group"
                        className="inline-flex rounded-lg border border-paper-border bg-paper-sunken p-0.5 text-xs"
                    >
                        {(
                            [
                                { id: 'adult', label: '18+ norms' },
                                { id: 'pediatric', label: '13-17 norms' },
                            ] as const
                        ).map((opt) => {
                            const active = releaseChoice === opt.id;
                            return (
                                <button
                                    key={opt.id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => onReleaseChange(opt.id)}
                                    className={`min-h-9 cursor-pointer rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                                        active
                                            ? 'bg-paper-primary text-paper-primary-ink'
                                            : 'text-paper-muted hover:text-paper-ink'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            );
                        })}
                    </div>

                    <div
                        role="group"
                        aria-label="Weather wave window"
                        className="inline-flex rounded-lg border border-paper-border bg-paper-sunken p-0.5 text-xs"
                    >
                        {(['14d', '30d', '90d'] as const).map((win) => {
                            const active = windowChoice === win;
                            return (
                                <button
                                    key={win}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => onWindowChange(win)}
                                    className={`min-h-9 cursor-pointer rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                                        active
                                            ? 'bg-paper-primary text-paper-primary-ink'
                                            : 'text-paper-muted hover:text-paper-ink'
                                    }`}
                                >
                                    {win}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            {wave.status === 'insufficient' || points.length === 0 ? (
                <div className="mt-5 rounded-lg border border-paper-subtle bg-paper-raised p-4 text-sm text-paper-muted">
                    Not enough shared check-ins in the{' '}
                    {releaseChoice === 'adult' ? '18+' : '13-17'} norm group yet
                    to draw a private weather wave.
                </div>
            ) : (
                <>
                    <div
                        className="mt-4 flex flex-wrap items-center gap-2"
                        role="group"
                        aria-label="Toggle wave traits"
                    >
                        {PULSE_DIMENSIONS.map((dim) => {
                            const active = visibleTraits[dim.id];
                            return (
                                <button
                                    key={dim.id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => toggleTrait(dim.id)}
                                    className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                        active
                                            ? 'border-paper-accent-ink bg-paper-accent text-paper-ink'
                                            : 'border-paper-subtle bg-paper-raised text-paper-muted opacity-70 hover:opacity-100'
                                    }`}
                                >
                                    <span
                                        aria-hidden="true"
                                        className="size-2.5 rounded-full"
                                        style={{
                                            backgroundColor:
                                                TRAIT_COLORS[dim.id],
                                        }}
                                    />
                                    {dim.wellnessLabel}
                                </button>
                            );
                        })}
                    </div>

                    <span className="sr-only" aria-live="polite">
                        {hoveredPoint
                            ? `${shortDate(hoveredPoint.date)}, ${hoveredPoint.entries} check-ins in rolling window`
                            : ''}
                    </span>

                    <div
                        ref={chartRef}
                        className="relative mt-4 w-full"
                        onMouseLeave={() => {
                            setSelectedIdx(null);
                            setHoverPos(null);
                        }}
                    >
                        {hoveredPoint && hoverPos && (
                            <div
                                data-wave-tooltip
                                role="tooltip"
                                style={{
                                    left: hoverPos.x,
                                    top: hoverPos.y,
                                    transform: hoverPos.flipBelow
                                        ? 'translate(-50%, 14px)'
                                        : 'translate(-50%, calc(-100% - 14px))',
                                }}
                                className="pointer-events-none absolute z-20 w-[236px] rounded-lg border border-paper-border bg-paper px-3 py-2.5 text-xs text-paper-ink shadow-lg"
                            >
                                <p className="font-semibold text-paper-ink">
                                    {shortDate(hoveredPoint.date)}
                                </p>
                                <p className="text-[11px] text-paper-muted">
                                    {hoveredPoint.entries} check-ins in rolling
                                    window
                                </p>
                                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 tabular-nums">
                                    {PULSE_DIMENSIONS.map((dim) => {
                                        const val = hoveredPoint[dim.id];
                                        return (
                                            <div
                                                key={dim.id}
                                                className="flex items-center justify-between gap-1 text-[11px]"
                                            >
                                                <dt className="inline-flex items-center gap-1 text-paper-muted">
                                                    <span
                                                        aria-hidden="true"
                                                        className="size-2 shrink-0 rounded-full"
                                                        style={{
                                                            backgroundColor:
                                                                TRAIT_COLORS[
                                                                    dim.id
                                                                ],
                                                        }}
                                                    />
                                                    {dim.wellnessLabel}
                                                </dt>
                                                <dd className="font-semibold text-paper-ink">
                                                    {typeof val === 'number'
                                                        ? `T ${val.toFixed(1)}`
                                                        : 'n/a'}
                                                </dd>
                                            </div>
                                        );
                                    })}
                                </dl>
                            </div>
                        )}
                        <svg
                            viewBox={`0 0 ${W} ${H}`}
                            role="img"
                            aria-label={`Clearing Weather Wave across ${windowChoice} for ${releaseChoice === 'adult' ? '18+' : '13-17'} norms`}
                            className="h-auto w-full select-none stroke-none"
                        >
                            {/* T 45-55 typical mid-band */}
                            <rect
                                x={PAD.left}
                                y={yAt(55)}
                                width={plotW}
                                height={yAt(45) - yAt(55)}
                                fill="currentColor"
                                opacity="0.06"
                            />
                            {[40, 45, 50, 55, 60].map((tick) => (
                                <g key={tick}>
                                    <line
                                        x1={PAD.left}
                                        x2={W - PAD.right}
                                        y1={yAt(tick)}
                                        y2={yAt(tick)}
                                        stroke="currentColor"
                                        strokeOpacity={
                                            tick === 50 ? 0.35 : 0.14
                                        }
                                        strokeDasharray={
                                            tick === 50 ? '5 4' : undefined
                                        }
                                    />
                                    <text
                                        x={PAD.left - 8}
                                        y={yAt(tick) + 4}
                                        textAnchor="end"
                                        fontSize="10"
                                        fill="currentColor"
                                        opacity="0.7"
                                    >
                                        T {tick}
                                    </text>
                                </g>
                            ))}

                            {seriesPaths.map(({ dim, segments }) =>
                                visibleTraits[dim.id]
                                    ? segments.map((d, idx) => (
                                          <path
                                              key={`${dim.id}-${idx}`}
                                              d={d}
                                              fill="none"
                                              stroke={TRAIT_COLORS[dim.id]}
                                              strokeWidth="2.6"
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                          />
                                      ))
                                    : null,
                            )}

                            {/* Interactive date scrubber columns */}
                            {points.map((pt, idx) => {
                                const cx = xAt(idx, points.length);
                                const colW = Math.max(
                                    8,
                                    plotW / Math.max(1, points.length),
                                );
                                const isSelected =
                                    hoveredPoint?.date === pt.date;
                                return (
                                    <g key={pt.date}>
                                        {isSelected && (
                                            <line
                                                x1={cx}
                                                x2={cx}
                                                y1={PAD.top}
                                                y2={H - PAD.bottom}
                                                stroke="currentColor"
                                                strokeOpacity="0.3"
                                                strokeDasharray="3 3"
                                            />
                                        )}
                                        {isSelected &&
                                            PULSE_DIMENSIONS.map((dim) => {
                                                const v = pt[dim.id];
                                                if (
                                                    !visibleTraits[dim.id] ||
                                                    typeof v !== 'number'
                                                )
                                                    return null;
                                                return (
                                                    <circle
                                                        key={dim.id}
                                                        cx={cx}
                                                        cy={yAt(v)}
                                                        r="4.5"
                                                        fill={
                                                            TRAIT_COLORS[dim.id]
                                                        }
                                                        stroke="var(--surface-paper)"
                                                        strokeWidth="2"
                                                    />
                                                );
                                            })}
                                        <rect
                                            x={cx - colW / 2}
                                            y={PAD.top}
                                            width={colW}
                                            height={plotH}
                                            fill="transparent"
                                            className="cursor-pointer"
                                            onMouseEnter={(event) => {
                                                setSelectedIdx(idx);
                                                updateHoverPosition(
                                                    event.clientX,
                                                    event.clientY,
                                                );
                                            }}
                                            onMouseMove={(event) => {
                                                updateHoverPosition(
                                                    event.clientX,
                                                    event.clientY,
                                                );
                                            }}
                                            onClick={(event) => {
                                                setSelectedIdx(idx);
                                                updateHoverPosition(
                                                    event.clientX,
                                                    event.clientY,
                                                );
                                            }}
                                        />
                                    </g>
                                );
                            })}

                            {tickIndices.map((idx) => (
                                <text
                                    key={points[idx]!.date}
                                    x={xAt(idx, points.length)}
                                    y={H - 10}
                                    textAnchor="middle"
                                    fontSize="10"
                                    fill="currentColor"
                                    opacity="0.7"
                                >
                                    {shortDate(points[idx]!.date)}
                                </text>
                            ))}
                        </svg>
                    </div>

                    <details className="mt-3 text-xs text-paper-muted">
                        <summary className="cursor-pointer font-medium text-paper-accent-ink">
                            View weather wave data table
                        </summary>
                        <div className="mt-2 max-h-56 overflow-x-auto rounded-lg border border-paper-subtle">
                            <table className="w-full border-collapse text-left text-xs tabular-nums">
                                <thead className="bg-paper-sunken text-paper-ink">
                                    <tr>
                                        <th className="px-3 py-2">Date</th>
                                        <th className="px-3 py-2">Rested</th>
                                        <th className="px-3 py-2">Positive</th>
                                        <th className="px-3 py-2">Calm</th>
                                        <th className="px-3 py-2">Energized</th>
                                        <th className="px-3 py-2">Entries</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-paper-subtle bg-paper-raised">
                                    {points.map((pt) => (
                                        <tr key={pt.date}>
                                            <td className="px-3 py-1.5 text-paper-ink">
                                                {pt.date}
                                            </td>
                                            <td className="px-3 py-1.5">
                                                {pt.rest !== null
                                                    ? pt.rest.toFixed(1)
                                                    : 'n/a'}
                                            </td>
                                            <td className="px-3 py-1.5">
                                                {pt.feelings !== null
                                                    ? pt.feelings.toFixed(1)
                                                    : 'n/a'}
                                            </td>
                                            <td className="px-3 py-1.5">
                                                {pt.pressure !== null
                                                    ? pt.pressure.toFixed(1)
                                                    : 'n/a'}
                                            </td>
                                            <td className="px-3 py-1.5">
                                                {pt.energy !== null
                                                    ? pt.energy.toFixed(1)
                                                    : 'n/a'}
                                            </td>
                                            <td className="px-3 py-1.5">
                                                {pt.entries}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </details>
                </>
            )}
        </section>
    );
}
