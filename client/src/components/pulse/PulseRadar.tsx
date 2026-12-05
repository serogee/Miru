import { Link } from 'react-router';
import {
    PULSE_DIMENSIONS,
    type PulseRadar,
    type PulseTraitScores,
} from '../../../../shared/pulse';

const SIZE = 290;
const CX = SIZE / 2;
const CY = SIZE / 2;
const RADIUS = 94;
const T_MIN = 30;
const T_MAX = 70;

const ANGLES: readonly number[] = [
    -Math.PI / 2, // top: Rested
    0, // right: Positive
    Math.PI / 2, // bottom: Calm
    Math.PI, // left: Energized
];

function radiusForT(t: number): number {
    const clamped = Math.max(T_MIN, Math.min(T_MAX, t));
    return ((clamped - T_MIN) / (T_MAX - T_MIN)) * RADIUS;
}

function polygonPoints(scores: PulseTraitScores): string {
    const values = [
        scores.rest,
        scores.feelings,
        scores.pressure,
        scores.energy,
    ];
    return values
        .map((v, idx) => {
            const r = radiusForT(v);
            const a = ANGLES[idx]!;
            return `${(CX + Math.cos(a) * r).toFixed(1)},${(CY + Math.sin(a) * r).toFixed(1)}`;
        })
        .join(' ');
}

export function PulseRadar({
    radar,
    signedIn,
}: {
    radar: PulseRadar;
    signedIn: boolean;
}) {
    const rings = [40, 50, 60, 70];

    return (
        <section
            aria-labelledby="pulse-radar-heading"
            data-pulse-radar
            className="rounded-xl border border-paper-border bg-paper p-5 text-paper-ink shadow-sm sm:p-7"
        >
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h2
                        id="pulse-radar-heading"
                        className="font-display text-2xl font-normal tracking-[-0.03em]"
                    >
                        You vs. Clearing Radar
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-paper-muted">
                        Clearing median ({radar.windowLabel},{' '}
                        {radar.releaseKind === 'adult' ? '18+' : '13-17'} norms)
                        with one entry per person.
                    </p>
                </div>
            </div>

            {radar.status === 'insufficient' || !radar.clearing ? (
                <div className="mt-5 rounded-lg border border-paper-subtle bg-paper-raised p-4 text-sm text-paper-muted">
                    At least 10 opted-in people in this age norm group are
                    needed before the clearing radar is shown.
                </div>
            ) : (
                <div className="mt-4 grid items-center gap-5 md:grid-cols-[minmax(0,290px)_minmax(0,1fr)]">
                    <div className="mx-auto w-full max-w-[290px]">
                        <svg
                            viewBox={`0 0 ${SIZE} ${SIZE}`}
                            role="img"
                            aria-label={
                                radar.user
                                    ? `Radar comparing your ${radar.user.name} check-in with the clearing median`
                                    : 'Radar showing the clearing median across Rested, Positive, Calm, and Energized'
                            }
                            className="h-auto w-full stroke-none"
                        >
                            {rings.map((ringT) => {
                                const r = radiusForT(ringT);
                                const pts = ANGLES.map(
                                    (a) =>
                                        `${(CX + Math.cos(a) * r).toFixed(1)},${(CY + Math.sin(a) * r).toFixed(1)}`,
                                ).join(' ');
                                return (
                                    <polygon
                                        key={ringT}
                                        points={pts}
                                        fill="none"
                                        stroke="currentColor"
                                        strokeOpacity={
                                            ringT === 50 ? 0.35 : 0.14
                                        }
                                        strokeDasharray={
                                            ringT === 50 ? '4 4' : undefined
                                        }
                                    />
                                );
                            })}
                            {ANGLES.map((a, idx) => (
                                <line
                                    key={idx}
                                    x1={CX}
                                    y1={CY}
                                    x2={CX + Math.cos(a) * RADIUS}
                                    y2={CY + Math.sin(a) * RADIUS}
                                    stroke="currentColor"
                                    strokeOpacity="0.16"
                                />
                            ))}

                            {/* Clearing median polygon */}
                            <polygon
                                points={polygonPoints(radar.clearing)}
                                fill="var(--trend-feelings)"
                                fillOpacity="0.2"
                                stroke="var(--trend-feelings)"
                                strokeWidth="2.2"
                            />

                            {/* Caller polygon overlay */}
                            {radar.user && (
                                <polygon
                                    points={polygonPoints(radar.user.scores)}
                                    fill="var(--trend-rest)"
                                    fillOpacity="0.28"
                                    stroke="var(--trend-rest)"
                                    strokeWidth="2.6"
                                />
                            )}

                            {/* Axis labels */}
                            {PULSE_DIMENSIONS.map((dim, idx) => {
                                const a = ANGLES[idx]!;
                                const lx = CX + Math.cos(a) * (RADIUS + 24);
                                const ly = CY + Math.sin(a) * (RADIUS + 20);
                                return (
                                    <text
                                        key={dim.id}
                                        x={lx}
                                        y={ly + 4}
                                        textAnchor="middle"
                                        fontSize="11"
                                        fontWeight="600"
                                        fill="currentColor"
                                    >
                                        {dim.wellnessLabel}
                                    </text>
                                );
                            })}
                        </svg>
                    </div>

                    <div className="min-w-0 space-y-3">
                        <div className="flex flex-wrap gap-3 text-xs">
                            <span className="inline-flex items-center gap-1.5">
                                <span
                                    aria-hidden="true"
                                    className="size-2.5 rounded-full"
                                    style={{
                                        backgroundColor:
                                            'var(--trend-feelings)',
                                    }}
                                />
                                Clearing median ({radar.distinctUsers} people)
                            </span>
                            {radar.user && (
                                <span className="inline-flex items-center gap-1.5 font-semibold">
                                    <span
                                        aria-hidden="true"
                                        className="size-2.5 rounded-full"
                                        style={{
                                            backgroundColor:
                                                'var(--trend-rest)',
                                        }}
                                    />
                                    You ({radar.user.name}
                                    {radar.user.code
                                        ? ` ${radar.user.code}`
                                        : ''}
                                    )
                                </span>
                            )}
                        </div>

                        <dl className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                            {PULSE_DIMENSIONS.map((dim) => {
                                const clearingVal = radar.clearing![dim.id];
                                const userVal = radar.user?.scores[dim.id];
                                return (
                                    <div
                                        key={dim.id}
                                        className="rounded-lg border border-paper-subtle bg-paper-raised p-2.5"
                                    >
                                        <dt className="font-semibold text-paper-ink">
                                            {dim.wellnessLabel}
                                        </dt>
                                        <dd className="mt-1 text-paper-muted">
                                            Clearing: T {clearingVal.toFixed(1)}
                                        </dd>
                                        {typeof userVal === 'number' && (
                                            <dd className="font-semibold text-paper-accent-ink">
                                                You: T {userVal.toFixed(1)}
                                            </dd>
                                        )}
                                    </div>
                                );
                            })}
                        </dl>

                        {!radar.user && (
                            <div className="rounded-lg border border-paper-subtle bg-paper-sunken/70 p-3 text-xs leading-relaxed text-paper-muted">
                                {signedIn ? (
                                    <>
                                        Complete a check-in to overlay your
                                        latest reflection on this diamond.{' '}
                                        <Link
                                            to="/checkin"
                                            className="font-semibold text-paper-accent-ink underline underline-offset-4"
                                        >
                                            Start a check-in
                                        </Link>
                                    </>
                                ) : (
                                    <>
                                        Want to see your own shape layered over
                                        the clearing?{' '}
                                        <Link
                                            to="/checkin"
                                            className="font-semibold text-paper-accent-ink underline underline-offset-4"
                                        >
                                            Take a check-in
                                        </Link>{' '}
                                        or{' '}
                                        <Link
                                            to="/login?returnTo=%2Fpulse"
                                            className="font-semibold text-paper-accent-ink underline underline-offset-4"
                                        >
                                            log in
                                        </Link>
                                        .
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
}
