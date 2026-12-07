import { Activity, ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
    PulseOverviewResponseSchema,
    PulseResponseSchema,
    type PulseOverviewResponse,
    type PulseResponse,
} from '../../../../shared/pulse';
import { containerPresentation } from './presentation';

function sparkPath(values: Array<number | null>): string {
    const valid = values
        .map((v, i) => (typeof v === 'number' ? { v, i } : null))
        .filter((x): x is { v: number; i: number } => x !== null);
    if (valid.length < 2) return '';
    const w = 220;
    const h = 58;
    const min = 38;
    const max = 62;
    return valid
        .map((pt, idx) => {
            const x = (pt.i / Math.max(1, values.length - 1)) * w;
            const clamped = Math.max(min, Math.min(max, pt.v));
            const y = h - ((clamped - min) / (max - min)) * (h - 10) - 5;
            return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(' ');
}

const PREVIEW_CACHE_TTL_MS = 60_000;

interface PreviewCacheEntry {
    apiBase: string;
    pulse: PulseResponse;
    overview: PulseOverviewResponse | null;
    fetchedAt: number;
}

let previewCache: PreviewCacheEntry | null = null;

function readFreshPreviewCache(apiBase: string): PreviewCacheEntry | null {
    if (
        previewCache &&
        previewCache.apiBase === apiBase &&
        Date.now() - previewCache.fetchedAt < PREVIEW_CACHE_TTL_MS
    ) {
        return previewCache;
    }
    return null;
}

export function ClearingPulsePreview() {
    const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(
        /\/$/,
        '',
    );
    const cached = readFreshPreviewCache(apiBase);
    const [pulse, setPulse] = useState<PulseResponse | null>(
        cached?.pulse ?? null,
    );
    const [overview, setOverview] = useState<PulseOverviewResponse | null>(
        cached?.overview ?? null,
    );

    useEffect(() => {
        if (readFreshPreviewCache(apiBase)) return;
        const controller = new AbortController();

        Promise.all([
            fetch(`${apiBase}/pulse?window=14d`, {
                credentials: 'include',
                headers: { Accept: 'application/json' },
                signal: controller.signal,
            })
                .then((res) => (res.ok ? res.json() : null))
                .then((json) => {
                    const parsed = PulseResponseSchema.safeParse(json);
                    return parsed.success ? parsed.data : null;
                })
                .catch(() => null),
            fetch(`${apiBase}/pulse/overview?window=7d`, {
                credentials: 'include',
                headers: { Accept: 'application/json' },
                signal: controller.signal,
            })
                .then((res) => (res.ok ? res.json() : null))
                .then((json) => {
                    const parsed = PulseOverviewResponseSchema.safeParse(json);
                    return parsed.success ? parsed.data : null;
                })
                .catch(() => null),
        ]).then(([pulseData, overviewData]) => {
            if (controller.signal.aborted) return;
            if (pulseData) {
                previewCache = {
                    apiBase,
                    pulse: pulseData,
                    overview: overviewData,
                    fetchedAt: Date.now(),
                };
            }
            setPulse(pulseData);
            setOverview(overviewData);
        });

        return () => controller.abort();
    }, [apiBase]);

    if (
        !pulse ||
        pulse.summary.status !== 'ready' ||
        pulse.wave.status !== 'ready'
    ) {
        return null;
    }

    const restPath = sparkPath(pulse.wave.points.map((p) => p.rest));
    const calmPath = sparkPath(pulse.wave.points.map((p) => p.pressure));
    const headline =
        overview?.status === 'ready' && overview.headline
            ? overview.headline
            : pulse.summary.topForms[0]
              ? `${pulse.summary.topForms[0].name} led the clearing across the past 7 days.`
              : 'See how the clearing is feeling this week.';

    return (
        <section
            aria-labelledby="clearing-pulse-preview-title"
            data-clearing-pulse-preview
            className="border-b border-[color:var(--line)] bg-forest-deep/70 py-10 sm:py-12"
        >
            <div className={containerPresentation}>
                <div className="rounded-2xl border border-chrome-border bg-chrome-raised p-5 text-cream shadow-lg sm:p-7">
                    <div className="grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-mint/40 bg-forest-light px-3 py-1 font-semibold text-mint">
                                    <Activity
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Clearing Pulse
                                </span>
                                {pulse.demoData && (
                                    <span className="rounded-full border border-chrome-border px-2.5 py-0.5 text-[11px] text-chrome-muted">
                                        Sample clearing data
                                    </span>
                                )}
                                <span className="text-chrome-muted">
                                    Anonymous 7-day weather across{' '}
                                    {pulse.summary.distinctUsers} people
                                </span>
                            </div>

                            <h2
                                id="clearing-pulse-preview-title"
                                className="mt-3 font-display text-2xl font-normal leading-snug tracking-[-0.03em] text-cream sm:text-[28px]"
                            >
                                {headline}
                            </h2>

                            {pulse.summary.topForms.length > 0 && (
                                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                                    {pulse.summary.topForms
                                        .slice(0, 3)
                                        .map((form) => (
                                            <span
                                                key={form.code}
                                                className="rounded-full border border-chrome-border bg-forest px-2.5 py-1 text-chrome-soft"
                                            >
                                                {form.name} ({form.sharePct}%)
                                            </span>
                                        ))}
                                </div>
                            )}
                        </div>

                        <div className="flex flex-col items-start gap-4 md:items-end">
                            {(restPath || calmPath) && (
                                <svg
                                    viewBox="0 0 220 58"
                                    role="img"
                                    aria-label="14-day clearing weather wave sparkline"
                                    className="h-14 w-56 shrink-0 stroke-none"
                                >
                                    <line
                                        x1="0"
                                        x2="220"
                                        y1="29"
                                        y2="29"
                                        stroke="currentColor"
                                        strokeOpacity="0.22"
                                        strokeDasharray="4 4"
                                    />
                                    {restPath && (
                                        <path
                                            d={restPath}
                                            fill="none"
                                            stroke="#7fd1a6"
                                            strokeWidth="2.4"
                                            strokeLinecap="round"
                                        />
                                    )}
                                    {calmPath && (
                                        <path
                                            d={calmPath}
                                            fill="none"
                                            stroke="#8cc3e8"
                                            strokeWidth="2"
                                            strokeLinecap="round"
                                            opacity="0.9"
                                        />
                                    )}
                                </svg>
                            )}

                            <Link
                                to="/pulse"
                                className="inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-mint px-4 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-mint-hover"
                            >
                                Explore Clearing Pulse
                                <ArrowRight
                                    className="size-4"
                                    aria-hidden="true"
                                />
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
