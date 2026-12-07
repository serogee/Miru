import { Check, ChevronDown, Plus, X } from 'lucide-react';
import {
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { Link } from 'react-router';
import {
    PULSE_DIMENSIONS,
    type PulseDimensionId,
    type PulseDriftResponse,
    type PulseDriftScope,
    type PulseDriftWindow,
    type PulseLeanFilters,
} from '../../../../shared/pulse';
import { Skeleton } from '../ui/primitives';

const DIMENSION_COLORS: Record<PulseDimensionId, string> = {
    rest: 'var(--trend-rest)',
    feelings: 'var(--trend-feelings)',
    pressure: 'var(--trend-pressure)',
    energy: 'var(--trend-energy)',
};

const W = 720;
const H = 310;
const LEFT_X = 166;
const RIGHT_X = 554;
const NODE_W = 14;
const TOP_Y = 30;
const BOT_Y = 286;
const NODE_GAP = 8;

const NODE_PALETTE = [
    'var(--trend-rest)',
    'var(--trend-feelings)',
    'var(--trend-pressure)',
    'var(--trend-energy)',
    'var(--trend-movement)',
    'var(--trend-food-drinks)',
    'var(--trend-access)',
];

function colorForNode(id: string, index: number): string {
    if (id === 'OTHER') return 'var(--ink-muted)';
    return NODE_PALETTE[index % NODE_PALETTE.length]!;
}

export function PulseDriftFlow({
    drift,
    loading,
    signedIn,
    scope,
    windowChoice,
    dims,
    leans,
    onScopeChange,
    onWindowChange,
    onDimsChange,
    onLeansChange,
}: {
    drift: PulseDriftResponse | null;
    loading: boolean;
    signedIn: boolean;
    scope: PulseDriftScope;
    windowChoice: PulseDriftWindow;
    dims: readonly PulseDimensionId[];
    leans: PulseLeanFilters;
    onScopeChange: (next: PulseDriftScope) => void;
    onWindowChange: (next: PulseDriftWindow) => void;
    onDimsChange: (next: PulseDimensionId[]) => void;
    onLeansChange: (next: PulseLeanFilters) => void;
}) {
    const [hoveredRibbon, setHoveredRibbon] = useState<string | null>(null);
    const [hoverPos, setHoverPos] = useState<{
        x: number;
        y: number;
        flipBelow: boolean;
    } | null>(null);
    const chartRef = useRef<HTMLDivElement>(null);
    const [filterMenuOpen, setFilterMenuOpen] = useState(false);
    const [menuPos, setMenuPos] = useState<{
        top: number;
        left: number;
        width: number;
        maxHeight: number;
        openAbove: boolean;
    }>({ top: 0, left: 8, width: 256, maxHeight: 280, openAbove: false });
    const filterMenuRoot = useRef<HTMLDivElement>(null);
    const filterTrigger = useRef<HTMLButtonElement>(null);
    const filterMenuId = useId();

    useLayoutEffect(() => {
        if (!filterMenuOpen) return;
        const place = () => {
            const trigger = filterTrigger.current;
            if (!trigger) return;
            const bounds = trigger.getBoundingClientRect();
            const gap = 6;
            const margin = 12;
            const width = Math.min(272, window.innerWidth - margin * 2);
            const below = window.innerHeight - bounds.bottom - margin - gap;
            const above = bounds.top - margin - gap;
            const preferred = 240;
            const openAbove = below < preferred && above > below;
            const available = Math.max(120, openAbove ? above : below);
            const maxHeight = Math.min(300, available);
            const left = Math.max(
                margin,
                Math.min(bounds.left, window.innerWidth - width - margin),
            );
            const top = openAbove ? bounds.top - gap : bounds.bottom + gap;
            setMenuPos({ top, left, width, maxHeight, openAbove });
        };
        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
        };
    }, [filterMenuOpen]);

    useEffect(() => {
        if (!filterMenuOpen) return;
        const onPointerDown = (event: PointerEvent) => {
            if (!filterMenuRoot.current?.contains(event.target as Node)) {
                setFilterMenuOpen(false);
            }
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                setFilterMenuOpen(false);
                filterTrigger.current?.focus();
            }
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [filterMenuOpen]);

    const layout = useMemo(() => {
        if (!drift || drift.status !== 'ready') return null;
        const leftTotal = drift.leftNodes.reduce((s, n) => s + n.count, 0);
        const rightTotal = drift.rightNodes.reduce((s, n) => s + n.count, 0);
        if (leftTotal <= 0 || rightTotal <= 0) return null;

        const maxNodes = Math.max(
            drift.leftNodes.length,
            drift.rightNodes.length,
        );
        const availH = Math.max(
            BOT_Y - TOP_Y,
            maxNodes * 22 + Math.max(0, maxNodes - 1) * NODE_GAP,
        );
        const leftAvail = Math.max(
            40,
            availH - NODE_GAP * Math.max(0, drift.leftNodes.length - 1),
        );
        const rightAvail = Math.max(
            40,
            availH - NODE_GAP * Math.max(0, drift.rightNodes.length - 1),
        );

        let y = TOP_Y;
        const leftBoxes = new Map<
            string,
            {
                id: string;
                label: string;
                count: number;
                sharePct: number;
                y: number;
                h: number;
                color: string;
                cursor: number;
            }
        >();
        drift.leftNodes.forEach((node, idx) => {
            const h = Math.max(12, (node.count / leftTotal) * leftAvail);
            leftBoxes.set(node.id, {
                ...node,
                y,
                h,
                color: colorForNode(node.id, idx),
                cursor: y,
            });
            y += h + NODE_GAP;
        });

        y = TOP_Y;
        const rightBoxes = new Map<
            string,
            {
                id: string;
                label: string;
                count: number;
                sharePct: number;
                y: number;
                h: number;
                color: string;
                cursor: number;
            }
        >();
        drift.rightNodes.forEach((node, idx) => {
            const h = Math.max(12, (node.count / rightTotal) * rightAvail);
            rightBoxes.set(node.id, {
                ...node,
                y,
                h,
                color: colorForNode(node.id, idx),
                cursor: y,
            });
            y += h + NODE_GAP;
        });

        const ribbons = drift.ribbons
            .map((r) => {
                const l = leftBoxes.get(r.from);
                const rt = rightBoxes.get(r.to);
                if (!l || !rt) return null;
                const lh = Math.max(2, (r.count / l.count) * l.h);
                const rh = Math.max(2, (r.count / rt.count) * rt.h);
                const y0 = l.cursor;
                const y1 = rt.cursor;
                l.cursor += lh;
                rt.cursor += rh;
                const x0 = LEFT_X + NODE_W;
                const x1 = RIGHT_X;
                const mid = (x0 + x1) / 2;
                const d = [
                    `M ${x0} ${y0.toFixed(1)}`,
                    `C ${mid} ${y0.toFixed(1)}, ${mid} ${y1.toFixed(1)}, ${x1} ${y1.toFixed(1)}`,
                    `L ${x1} ${(y1 + rh).toFixed(1)}`,
                    `C ${mid} ${(y1 + rh).toFixed(1)}, ${mid} ${(y0 + lh).toFixed(1)}, ${x0} ${(y0 + lh).toFixed(1)}`,
                    'Z',
                ].join(' ');
                return {
                    ...r,
                    key: `${r.from}->${r.to}`,
                    d,
                    color: l.color,
                    fromLabel: l.label,
                    toLabel: rt.label,
                    shareOfToPct:
                        rt.count > 0
                            ? Math.round((r.count / rt.count) * 100)
                            : 0,
                };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);

        const leftNodes = [...leftBoxes.values()];
        const rightNodes = [...rightBoxes.values()];
        const leftBottom = leftNodes.length
            ? leftNodes.at(-1)!.y + leftNodes.at(-1)!.h
            : BOT_Y;
        const rightBottom = rightNodes.length
            ? rightNodes.at(-1)!.y + rightNodes.at(-1)!.h
            : BOT_Y;
        const svgHeight = Math.ceil(Math.max(H, leftBottom, rightBottom) + 18);

        return {
            leftNodes,
            rightNodes,
            ribbons,
            svgHeight,
        };
    }, [drift]);

    const hoveredRibbonData =
        layout?.ribbons.find((r) => r.key === hoveredRibbon) ?? null;

    function updateHoverPosition(clientX: number, clientY: number) {
        const container = chartRef.current;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        const pad = 110;
        const x = Math.max(
            Math.min(pad, rect.width / 2),
            Math.min(
                rect.width - Math.min(pad, rect.width / 2),
                clientX - rect.left,
            ),
        );
        const y = Math.max(8, Math.min(rect.height - 8, clientY - rect.top));
        setHoverPos({ x, y, flipBelow: y < 72 });
    }

    function toggleDim(id: PulseDimensionId) {
        if (dims.includes(id)) {
            if (dims.length <= 1) return;
            onDimsChange(dims.filter((d) => d !== id));
            return;
        }
        const ordered = PULSE_DIMENSIONS.map((d) => d.id).filter(
            (candidate) => candidate === id || dims.includes(candidate),
        );
        onDimsChange(ordered);
    }

    function setLean(id: PulseDimensionId, value: string | null) {
        onLeansChange({
            ...leans,
            [id]: value,
        } as PulseLeanFilters);
    }

    function clearLeans() {
        onLeansChange({
            rest: null,
            feelings: null,
            pressure: null,
            energy: null,
        });
    }

    const hasAnyLean = Boolean(
        leans.rest || leans.feelings || leans.pressure || leans.energy,
    );

    const windowOptions: readonly { id: PulseDriftWindow; label: string }[] =
        scope === 'user'
            ? [
                  { id: 'all', label: 'All pairs' },
                  { id: '90d', label: '90d' },
                  { id: '30d', label: '30d' },
              ]
            : [
                  { id: 'week', label: 'This week' },
                  { id: '30d', label: '30d' },
                  { id: '90d', label: '90d' },
              ];

    return (
        <section
            aria-labelledby="pulse-drift-heading"
            aria-busy={loading}
            data-pulse-drift-flow
            className="rounded-xl border border-paper-border bg-paper p-5 text-paper-ink shadow-sm sm:p-7"
        >
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <h2
                        id="pulse-drift-heading"
                        className="font-display text-2xl font-normal tracking-[-0.03em]"
                    >
                        7-Day Drift Flow
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-paper-muted">
                        How check-ins shift between two reflections spaced 5 to
                        9 days apart. Pick 1 to 4 traits and filter by starting
                        state.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div
                        role="group"
                        aria-label="Drift flow scope"
                        className="inline-flex rounded-lg border border-paper-border bg-paper-sunken p-0.5 text-xs"
                    >
                        <button
                            type="button"
                            aria-pressed={scope === 'clearing'}
                            onClick={() => onScopeChange('clearing')}
                            className={`min-h-9 cursor-pointer rounded-md px-3 py-1.5 font-medium transition-colors ${
                                scope === 'clearing'
                                    ? 'bg-paper-primary text-paper-primary-ink'
                                    : 'text-paper-muted hover:text-paper-ink'
                            }`}
                        >
                            Clearing
                        </button>
                        <button
                            type="button"
                            aria-pressed={scope === 'user'}
                            onClick={() => onScopeChange('user')}
                            className={`min-h-9 cursor-pointer rounded-md px-3 py-1.5 font-medium transition-colors ${
                                scope === 'user'
                                    ? 'bg-paper-primary text-paper-primary-ink'
                                    : 'text-paper-muted hover:text-paper-ink'
                            }`}
                        >
                            My drifts
                        </button>
                    </div>

                    <div
                        role="group"
                        aria-label="Drift flow window"
                        className="inline-flex rounded-lg border border-paper-border bg-paper-sunken p-0.5 text-xs"
                    >
                        {windowOptions.map((opt) => {
                            const active = windowChoice === opt.id;
                            return (
                                <button
                                    key={opt.id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => onWindowChange(opt.id)}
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
                </div>
            </div>

            {/* Dimension selector */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-paper-muted">
                    Traits ({dims.length}/4):
                </span>
                {PULSE_DIMENSIONS.map((dim) => {
                    const active = dims.includes(dim.id);
                    return (
                        <button
                            key={dim.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleDim(dim.id)}
                            className={`min-h-9 cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                active
                                    ? 'border-paper-accent-ink bg-paper-accent text-paper-ink'
                                    : 'border-paper-subtle bg-paper-raised text-paper-muted hover:text-paper-ink'
                            }`}
                        >
                            {dim.label}
                        </button>
                    );
                })}
            </div>

            {/* Start-side lean filters */}
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-paper-subtle bg-paper-raised p-3 text-xs">
                <span className="font-semibold text-paper-muted">
                    Started as:
                </span>

                <div ref={filterMenuRoot} className="relative">
                    <button
                        ref={filterTrigger}
                        type="button"
                        aria-haspopup="menu"
                        aria-expanded={filterMenuOpen}
                        aria-controls={filterMenuId}
                        onClick={() => setFilterMenuOpen((open) => !open)}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-paper-border bg-paper px-3 py-1.5 text-xs font-medium text-paper-ink transition-colors hover:border-paper-accent-ink hover:bg-paper-accent"
                    >
                        <Plus className="size-3.5" aria-hidden="true" />
                        Add filter
                        <ChevronDown
                            className={`size-3.5 text-paper-muted transition-transform duration-150 ${filterMenuOpen ? 'rotate-180' : ''}`}
                            aria-hidden="true"
                        />
                    </button>

                    {filterMenuOpen && (
                        <div
                            id={filterMenuId}
                            role="menu"
                            aria-label="Add starting filter"
                            style={{
                                top: menuPos.top,
                                left: menuPos.left,
                                width: menuPos.width,
                                maxHeight: menuPos.maxHeight,
                                transform: menuPos.openAbove
                                    ? 'translateY(-100%)'
                                    : undefined,
                            }}
                            className="fixed z-40 overflow-y-auto overscroll-contain rounded-xl border border-paper-border bg-paper p-2 text-paper-ink shadow-xl"
                        >
                            {PULSE_DIMENSIONS.map((dim) => {
                                const color = DIMENSION_COLORS[dim.id];
                                const current = leans[dim.id];
                                return (
                                    <div
                                        key={dim.id}
                                        className="border-b border-paper-subtle/60 py-1.5 first:pt-0.5 last:border-b-0 last:pb-0.5"
                                    >
                                        <p className="mb-1 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-paper-muted">
                                            <span
                                                aria-hidden="true"
                                                className="size-2 rounded-full"
                                                style={{
                                                    backgroundColor: color,
                                                }}
                                            />
                                            {dim.label}
                                        </p>
                                        <div className="grid grid-cols-2 gap-1">
                                            {(
                                                [
                                                    {
                                                        val: dim.highLetter,
                                                        label: dim.highLabel,
                                                    },
                                                    {
                                                        val: dim.lowLetter,
                                                        label: dim.lowLabel,
                                                    },
                                                ] as const
                                            ).map((choice) => {
                                                const active =
                                                    current === choice.val;
                                                return (
                                                    <button
                                                        key={choice.val}
                                                        type="button"
                                                        role="menuitem"
                                                        aria-label={`${dim.label}: ${choice.label}`}
                                                        onClick={() => {
                                                            setLean(
                                                                dim.id,
                                                                choice.val,
                                                            );
                                                            setFilterMenuOpen(
                                                                false,
                                                            );
                                                        }}
                                                        style={
                                                            active
                                                                ? {
                                                                      borderColor: `color-mix(in srgb, ${color} 45%, transparent)`,
                                                                      backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`,
                                                                  }
                                                                : undefined
                                                        }
                                                        className={`flex min-h-8 cursor-pointer items-center justify-between gap-1 rounded-lg border px-2 py-1 text-left text-xs transition-colors hover:bg-paper-sunken ${
                                                            active
                                                                ? 'font-semibold text-paper-ink'
                                                                : 'border-transparent text-paper-muted hover:text-paper-ink'
                                                        }`}
                                                    >
                                                        <span className="truncate">
                                                            {choice.label}
                                                        </span>
                                                        {active && (
                                                            <Check
                                                                className="size-3.5 shrink-0"
                                                                style={{
                                                                    color,
                                                                }}
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {PULSE_DIMENSIONS.map((dim) => {
                    const current = leans[dim.id];
                    if (!current) return null;
                    const typeLabel =
                        current === dim.highLetter
                            ? dim.highLabel
                            : dim.lowLabel;
                    const color = DIMENSION_COLORS[dim.id];
                    return (
                        <span
                            key={dim.id}
                            data-drift-filter-pill={dim.id}
                            style={{
                                borderColor: `color-mix(in srgb, ${color} 45%, transparent)`,
                                backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`,
                            }}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border pl-2.5 pr-1.5 py-1 text-xs font-medium text-paper-ink"
                        >
                            <span
                                aria-hidden="true"
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: color }}
                            />
                            <span>
                                {dim.label}: {typeLabel}
                            </span>
                            <button
                                type="button"
                                aria-label={`Remove ${dim.label}: ${typeLabel} filter`}
                                onClick={() => setLean(dim.id, null)}
                                className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full text-paper-muted transition-colors hover:bg-paper-sunken hover:text-paper-ink"
                            >
                                <X className="size-3" aria-hidden="true" />
                            </button>
                        </span>
                    );
                })}

                {hasAnyLean && (
                    <button
                        type="button"
                        onClick={clearLeans}
                        className="ml-auto cursor-pointer text-xs font-semibold text-paper-accent-ink underline underline-offset-4"
                    >
                        Clear filters
                    </button>
                )}
            </div>

            {loading && !drift ? (
                <div className="mt-5 space-y-3" role="status" aria-busy="true">
                    <span className="sr-only">Loading 7-Day Drift Flow...</span>
                    <Skeleton className="h-64 w-full rounded-lg" />
                </div>
            ) : !drift || drift.status === 'unauthenticated' ? (
                <div className="mt-5 rounded-lg border border-paper-subtle bg-paper-raised p-4 text-sm text-paper-muted">
                    <p>
                        {signedIn
                            ? 'Save check-ins at least 5 days apart to see your own 7-day drift flow.'
                            : 'Log in to explore your personal 7-day drift flow across saved check-ins.'}
                    </p>
                    {!signedIn && (
                        <Link
                            to="/login?returnTo=%2Fpulse"
                            className="mt-2 inline-block text-xs font-semibold text-paper-accent-ink underline underline-offset-4"
                        >
                            Log in to view My drifts
                        </Link>
                    )}
                </div>
            ) : drift.status === 'empty' ? (
                <div className="mt-5 rounded-lg border border-paper-subtle bg-paper-raised p-4 text-sm text-paper-muted">
                    <p>
                        No personal 7-day check-in pairs match these filters
                        yet. Check in again 5 to 9 days after a saved entry to
                        see how your form drifts.
                    </p>
                    {hasAnyLean && (
                        <button
                            type="button"
                            onClick={clearLeans}
                            className="mt-2 cursor-pointer text-xs font-semibold text-paper-accent-ink underline underline-offset-4"
                        >
                            Clear starting filters
                        </button>
                    )}
                </div>
            ) : drift.status === 'filtered-too-narrow' ? (
                <div className="mt-5 rounded-lg border border-paper-subtle bg-paper-raised p-4 text-sm text-paper-muted">
                    <p>
                        This filter matches fewer than {drift.minUsers} people,
                        so it is hidden to protect privacy.
                    </p>
                    <button
                        type="button"
                        onClick={clearLeans}
                        className="mt-2 cursor-pointer text-xs font-semibold text-paper-accent-ink underline underline-offset-4"
                    >
                        Reset starting filters
                    </button>
                </div>
            ) : drift.status === 'insufficient' || !layout ? (
                <div className="mt-5 rounded-lg border border-paper-subtle bg-paper-raised p-4 text-sm text-paper-muted">
                    At least {drift.minUsers} people with 7-day check-in pairs
                    are needed before the shared drift flow appears.
                </div>
            ) : (
                <>
                    <span className="sr-only" aria-live="polite">
                        {hoveredRibbonData
                            ? `${hoveredRibbonData.fromLabel} to ${hoveredRibbonData.toLabel}, ${hoveredRibbonData.shareOfFromPct}% of starting group, ${hoveredRibbonData.shareOfToPct}% of ending group (${hoveredRibbonData.count} ${hoveredRibbonData.count === 1 ? 'pair' : 'pairs'})`
                            : ''}
                    </span>

                    <div
                        ref={chartRef}
                        className={`relative mt-4 w-full transition-opacity ${loading ? 'opacity-60' : ''}`}
                        onMouseLeave={() => {
                            setHoveredRibbon(null);
                            setHoverPos(null);
                        }}
                    >
                        {hoveredRibbonData && hoverPos && (
                            <div
                                data-drift-tooltip
                                role="tooltip"
                                style={{
                                    left: hoverPos.x,
                                    top: hoverPos.y,
                                    transform: hoverPos.flipBelow
                                        ? 'translate(-50%, 14px)'
                                        : 'translate(-50%, calc(-100% - 14px))',
                                }}
                                className="pointer-events-none absolute z-20 max-w-[260px] rounded-lg border border-paper-border bg-paper px-3 py-2 text-xs text-paper-ink shadow-lg"
                            >
                                <p className="font-medium leading-snug">
                                    <strong className="text-paper-ink">
                                        {hoveredRibbonData.fromLabel}
                                    </strong>{' '}
                                    to{' '}
                                    <strong className="text-paper-ink">
                                        {hoveredRibbonData.toLabel}
                                    </strong>
                                    {hoveredRibbonData.isLatest && (
                                        <span className="ml-1.5 inline-block rounded-full bg-paper-accent px-2 py-0.5 text-[10px] font-semibold text-paper-accent-ink">
                                            Latest pair
                                        </span>
                                    )}
                                </p>
                                <p className="mt-0.5 tabular-nums text-paper-muted">
                                    {hoveredRibbonData.shareOfFromPct}% of
                                    starting group,{' '}
                                    {hoveredRibbonData.shareOfToPct}% of ending
                                    group ({hoveredRibbonData.count}{' '}
                                    {hoveredRibbonData.count === 1
                                        ? 'pair'
                                        : 'pairs'}
                                    )
                                </p>
                            </div>
                        )}
                        <svg
                            viewBox={`0 0 ${W} ${layout.svgHeight}`}
                            role="img"
                            aria-label={`7-Day Drift Flow from ${drift.leftAxisLabel} to ${drift.rightAxisLabel}`}
                            className="h-auto w-full select-none stroke-none"
                        >
                            <text
                                x={LEFT_X + NODE_W / 2}
                                y={16}
                                textAnchor="middle"
                                fontSize="11"
                                fontWeight="600"
                                fill="currentColor"
                                opacity="0.75"
                            >
                                {drift.leftAxisLabel}
                            </text>
                            <text
                                x={RIGHT_X + NODE_W / 2}
                                y={16}
                                textAnchor="middle"
                                fontSize="11"
                                fontWeight="600"
                                fill="currentColor"
                                opacity="0.75"
                            >
                                {drift.rightAxisLabel}
                            </text>

                            {/* Flow ribbons */}
                            {layout.ribbons.map((ribbon) => {
                                const highlighted =
                                    hoveredRibbon === ribbon.key ||
                                    (!hoveredRibbon && ribbon.isLatest);
                                const dimmed =
                                    Boolean(hoveredRibbon) &&
                                    hoveredRibbon !== ribbon.key;
                                return (
                                    <path
                                        key={ribbon.key}
                                        d={ribbon.d}
                                        fill={ribbon.color}
                                        fillOpacity={
                                            highlighted
                                                ? 0.65
                                                : dimmed
                                                  ? 0.12
                                                  : 0.34
                                        }
                                        stroke={
                                            ribbon.isLatest
                                                ? 'var(--ink-primary)'
                                                : 'none'
                                        }
                                        strokeWidth={ribbon.isLatest ? 1.2 : 0}
                                        className="cursor-pointer transition-opacity"
                                        onMouseEnter={(event) => {
                                            setHoveredRibbon(ribbon.key);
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
                                        onMouseLeave={() => {
                                            setHoveredRibbon(null);
                                            setHoverPos(null);
                                        }}
                                        onClick={(event) => {
                                            setHoveredRibbon(ribbon.key);
                                            updateHoverPosition(
                                                event.clientX,
                                                event.clientY,
                                            );
                                        }}
                                    />
                                );
                            })}

                            {/* Left nodes */}
                            {layout.leftNodes.map((node) => (
                                <g key={`l-${node.id}`}>
                                    <rect
                                        x={LEFT_X}
                                        y={node.y}
                                        width={NODE_W}
                                        height={node.h}
                                        rx="3"
                                        fill={node.color}
                                    />
                                    <text
                                        x={LEFT_X - 8}
                                        y={node.y + node.h / 2 + 4}
                                        textAnchor="end"
                                        fontSize="11"
                                        fill="currentColor"
                                    >
                                        {node.label} ({node.sharePct}%)
                                    </text>
                                </g>
                            ))}

                            {/* Right nodes */}
                            {layout.rightNodes.map((node) => (
                                <g key={`r-${node.id}`}>
                                    <rect
                                        x={RIGHT_X}
                                        y={node.y}
                                        width={NODE_W}
                                        height={node.h}
                                        rx="3"
                                        fill={node.color}
                                    />
                                    <text
                                        x={RIGHT_X + NODE_W + 8}
                                        y={node.y + node.h / 2 + 4}
                                        textAnchor="start"
                                        fontSize="11"
                                        fill="currentColor"
                                    >
                                        {node.label} ({node.sharePct}%)
                                    </text>
                                </g>
                            ))}
                        </svg>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-paper-muted">
                        <span>
                            {drift.totalPairs}{' '}
                            {drift.totalPairs === 1 ? 'pair' : 'pairs'} across{' '}
                            {drift.distinctUsers}{' '}
                            {drift.distinctUsers === 1 ? 'person' : 'people'} (
                            {drift.resolvedWindow} window)
                        </span>
                        {drift.foldedSmallBuckets && (
                            <span>
                                Smaller groups are folded into Other forms to
                                protect privacy.
                            </span>
                        )}
                    </div>

                    <details className="mt-3 text-xs text-paper-muted">
                        <summary className="cursor-pointer font-medium text-paper-accent-ink">
                            View drift transition table
                        </summary>
                        <div className="mt-2 max-h-56 overflow-x-auto rounded-lg border border-paper-subtle">
                            <table className="w-full border-collapse text-left text-xs tabular-nums">
                                <thead className="bg-paper-sunken text-paper-ink">
                                    <tr>
                                        <th className="px-3 py-2">
                                            {drift.leftAxisLabel}
                                        </th>
                                        <th className="px-3 py-2">
                                            {drift.rightAxisLabel}
                                        </th>
                                        <th className="px-3 py-2">
                                            Share of start
                                        </th>
                                        <th className="px-3 py-2">
                                            Share of end
                                        </th>
                                        <th className="px-3 py-2">Pairs</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-paper-subtle bg-paper-raised">
                                    {layout.ribbons.map((r) => (
                                        <tr key={r.key}>
                                            <td className="px-3 py-1.5 text-paper-ink">
                                                {r.fromLabel}
                                            </td>
                                            <td className="px-3 py-1.5 text-paper-ink">
                                                {r.toLabel}
                                            </td>
                                            <td className="px-3 py-1.5">
                                                {r.shareOfFromPct}%
                                            </td>
                                            <td className="px-3 py-1.5">
                                                {r.shareOfToPct}%
                                            </td>
                                            <td className="px-3 py-1.5">
                                                {r.count}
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
