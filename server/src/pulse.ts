import { addDays, daysBetween } from '../../shared/dates.ts';
import type { Reflection } from '../../shared/contracts.ts';
import {
    driftStateKey,
    driftStateLabel,
    MIMU_FORM_NAMES,
    PULSE_DIMENSIONS,
    PULSE_MIN_CELL_USERS,
    PULSE_MIN_USERS,
    pulseWellnessTScore,
    type PulseDemoMode,
    type PulseDimensionId,
    type PulseDriftNode,
    type PulseDriftResponse,
    type PulseDriftRibbon,
    type PulseDriftScope,
    type PulseDriftWindow,
    type PulseLeanFilters,
    type PulseRadar,
    type PulseReleaseKind,
    type PulseResponse,
    type PulseTraitScores,
    type PulseWave,
    type PulseWavePoint,
    type PulseWaveWindow,
} from '../../shared/pulse.ts';
import type { PulseSourceRow } from './store/types.ts';

const CORE_IDS: readonly PulseDimensionId[] = [
    'rest',
    'feelings',
    'pressure',
    'energy',
];

export type PulseOverviewInput = {
    windowLabel: '7d' | '30d' | '90d';
    distinctUsers: number;
    entries: number;
    topForms: Array<{ code: string; name: string; sharePct: number }>;
    axisSplits: {
        rested: number;
        positive: number;
        calm: number;
        energized: number;
    };
    peakDay: { heaviest: string | null; lightest: string | null };
    topContextLink: string | null;
    driftHighlight: string | null;
};

export function resolvePulseDemoMode(
    _backendMode: 'demo' | 'live',
    rawEnv: string | undefined = process.env.MIRU_PULSE_DEMO_DATA,
): PulseDemoMode {
    const cleaned = rawEnv?.trim().toLowerCase();
    if (cleaned === 'true' || cleaned === '1') return 'true';
    if (cleaned === 'false' || cleaned === '0') return 'false';
    return 'auto';
}

export function resolvePulseMinUsers(
    rawEnv: string | undefined = process.env.MIRU_PULSE_MIN_USERS,
): number {
    if (!rawEnv?.trim()) return PULSE_MIN_USERS;
    const parsed = Number.parseInt(rawEnv.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1) return PULSE_MIN_USERS;
    return parsed;
}

export function releaseKindFor(
    releaseVersion: string,
): PulseReleaseKind | null {
    const id = releaseVersion.toLowerCase();
    if (id.includes('pediatric')) return 'pediatric';
    if (id.includes('adult')) return 'adult';
    return null;
}

export function rowFromReflection(
    userId: string,
    reflection: Reflection,
): PulseSourceRow {
    return {
        userId,
        entryDate: reflection.entryDate,
        releaseVersion: reflection.result.releaseId,
        code: reflection.result.code,
        contextCode: reflection.result.contextCode,
        dimensions: reflection.result.dimensions.map((d) => ({
            id: d.id,
            letter: d.letter,
            tScore: d.tScore ?? null,
            orientation: d.orientation,
        })),
    };
}

function round1(value: number): number {
    return Math.round(value * 10) / 10;
}

function mean(values: number[]): number {
    return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1
        ? sorted[mid]!
        : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function extractTraitScores(row: PulseSourceRow): PulseTraitScores | null {
    const out: Partial<Record<PulseDimensionId, number>> = {};
    for (const id of CORE_IDS) {
        const dim = row.dimensions.find((d) => d.id === id);
        if (!dim || typeof dim.tScore !== 'number') return null;
        out[id] = pulseWellnessTScore(id, dim.tScore, dim.orientation);
    }
    return {
        rest: round1(out.rest!),
        feelings: round1(out.feelings!),
        pressure: round1(out.pressure!),
        energy: round1(out.energy!),
    };
}

function latestPerUser(rows: PulseSourceRow[]): PulseSourceRow[] {
    const byUser = new Map<string, PulseSourceRow>();
    for (const row of rows) {
        const existing = byUser.get(row.userId);
        if (!existing || row.entryDate > existing.entryDate) {
            byUser.set(row.userId, row);
        }
    }
    return [...byUser.values()];
}

function waveDays(window: PulseWaveWindow): number {
    return window === '14d' ? 14 : window === '90d' ? 90 : 30;
}

export function buildWeatherWave(
    rows: PulseSourceRow[],
    input: {
        todayDate: string;
        window: PulseWaveWindow;
        releaseKind: PulseReleaseKind;
        minUsers: number;
    },
): PulseWave {
    const days = waveDays(input.window);
    const startDate = addDays(input.todayDate, -(days - 1));
    const eligible = rows.filter(
        (r) =>
            r.entryDate >= startDate &&
            r.entryDate <= input.todayDate &&
            releaseKindFor(r.releaseVersion) === input.releaseKind &&
            extractTraitScores(r) !== null,
    );
    const distinctUsers = new Set(eligible.map((r) => r.userId)).size;
    if (distinctUsers < input.minUsers) {
        return {
            status: 'insufficient',
            window: input.window,
            releaseKind: input.releaseKind,
            smoothingDays: 1,
            distinctUsers,
            totalEntries: eligible.length,
            points: [],
        };
    }

    const byDate = new Map<string, PulseSourceRow[]>();
    for (const row of eligible) {
        const list = byDate.get(row.entryDate);
        if (list) list.push(row);
        else byDate.set(row.entryDate, [row]);
    }

    // Decide whether single-day buckets clear k-anonymity often enough; if sparse, use 3-day rolling buckets.
    const calendarDates: string[] = [];
    for (let i = 0; i < days; i++) {
        calendarDates.push(addDays(startDate, i));
    }
    const qualifiedSingleDays = calendarDates.filter((d) => {
        const list = byDate.get(d);
        return (
            list && new Set(list.map((r) => r.userId)).size >= input.minUsers
        );
    }).length;
    const smoothingDays = qualifiedSingleDays >= Math.ceil(days / 3) ? 1 : 3;

    const points: PulseWavePoint[] = [];
    for (let i = 0; i < calendarDates.length; i++) {
        const date = calendarDates[i]!;
        const bucketRows: PulseSourceRow[] = [];
        for (let offset = 0; offset < smoothingDays; offset++) {
            const dIdx = i - offset;
            if (dIdx < 0) continue;
            const list = byDate.get(calendarDates[dIdx]!);
            if (list) bucketRows.push(...list);
        }
        const bucketUsers = new Set(bucketRows.map((r) => r.userId)).size;
        if (bucketUsers < input.minUsers) continue;
        // Deduplicate per user inside a rolling bucket so one user never dominates.
        const deduped = latestPerUser(bucketRows);
        const scores = deduped
            .map(extractTraitScores)
            .filter((s): s is PulseTraitScores => s !== null);
        if (scores.length < input.minUsers) continue;
        points.push({
            date,
            rest: round1(mean(scores.map((s) => s.rest))),
            feelings: round1(mean(scores.map((s) => s.feelings))),
            pressure: round1(mean(scores.map((s) => s.pressure))),
            energy: round1(mean(scores.map((s) => s.energy))),
            entries: deduped.length,
        });
    }

    if (points.length === 0) {
        return {
            status: 'insufficient',
            window: input.window,
            releaseKind: input.releaseKind,
            smoothingDays,
            distinctUsers,
            totalEntries: eligible.length,
            points: [],
        };
    }

    return {
        status: 'ready',
        window: input.window,
        releaseKind: input.releaseKind,
        smoothingDays,
        distinctUsers,
        totalEntries: eligible.length,
        points,
    };
}

export function buildRadarSnapshot(
    rows: PulseSourceRow[],
    userLatest: Reflection | null,
    input: {
        todayDate: string;
        releaseKind: PulseReleaseKind;
        minUsers: number;
    },
): PulseRadar {
    const userRadar = (() => {
        if (!userLatest) return null;
        const scores = extractTraitScores(
            rowFromReflection('caller', userLatest),
        );
        if (!scores) return null;
        const code = userLatest.result.code;
        const name =
            (code && MIMU_FORM_NAMES[code]
                ? `${MIMU_FORM_NAMES[code]} Mimu`
                : userLatest.result.name) || 'Your Mimu';
        return {
            entryDate: userLatest.entryDate,
            code,
            name,
            scores,
        };
    })();

    const windows: Array<{ label: '7d' | '30d' | '90d'; days: number }> = [
        { label: '7d', days: 7 },
        { label: '30d', days: 30 },
        { label: '90d', days: 90 },
    ];

    for (const w of windows) {
        const startDate = addDays(input.todayDate, -(w.days - 1));
        const inWindow = rows.filter(
            (r) =>
                r.entryDate >= startDate &&
                r.entryDate <= input.todayDate &&
                releaseKindFor(r.releaseVersion) === input.releaseKind &&
                extractTraitScores(r) !== null,
        );
        const deduped = latestPerUser(inWindow);
        if (deduped.length < input.minUsers) continue;
        const scores = deduped
            .map(extractTraitScores)
            .filter((s): s is PulseTraitScores => s !== null);
        if (scores.length < input.minUsers) continue;
        return {
            status: 'ready',
            windowLabel: w.label,
            releaseKind: input.releaseKind,
            distinctUsers: scores.length,
            clearing: {
                rest: round1(median(scores.map((s) => s.rest))),
                feelings: round1(median(scores.map((s) => s.feelings))),
                pressure: round1(median(scores.map((s) => s.pressure))),
                energy: round1(median(scores.map((s) => s.energy))),
            },
            user: userRadar,
        };
    }

    return {
        status: 'insufficient',
        windowLabel: '7d',
        releaseKind: input.releaseKind,
        distinctUsers: 0,
        clearing: null,
        user: userRadar,
    };
}

type DriftPair = {
    userId: string;
    fromCode: string;
    toCode: string;
    fromDate: string;
    toDate: string;
};

function validFormCode(code: string | null): code is string {
    return typeof code === 'string' && /^[RS][PL][CT][ED]$/.test(code);
}

/**
 * Finds qualifying 7-14 day pairs for each user.
 * - For `week` (Clearing): each user's latest entry in the last 7 days paired
 *   with their most recent entry 7-14 days earlier (1 pair per active user).
 * - For multi-week windows (`30d`, `90d`, `all`): all non-overlapping 7-14 day
 *   transitions whose destination `toDate` lands inside the window (for `user`
 *   scope, also allows nearest >= 7 day prior entry when sparse).
 */
function extractDriftPairs(
    rows: PulseSourceRow[],
    input: {
        todayDate: string;
        window: PulseDriftWindow;
        scope: PulseDriftScope;
    },
): DriftPair[] {
    const byUser = new Map<string, PulseSourceRow[]>();
    for (const row of rows) {
        if (!validFormCode(row.code)) continue;
        if (row.entryDate > input.todayDate) continue;
        const list = byUser.get(row.userId);
        if (list) list.push(row);
        else byUser.set(row.userId, [row]);
    }

    const minToDate =
        input.window === 'week'
            ? addDays(input.todayDate, -6)
            : input.window === '30d'
              ? addDays(input.todayDate, -29)
              : input.window === '90d'
                ? addDays(input.todayDate, -89)
                : null;

    const pairs: DriftPair[] = [];

    for (const [userId, userRows] of byUser) {
        // Deduplicate by entryDate and sort ascending.
        const uniqueByDate = new Map<string, PulseSourceRow>();
        for (const r of userRows) uniqueByDate.set(r.entryDate, r);
        const sorted = [...uniqueByDate.values()].sort((a, b) =>
            a.entryDate.localeCompare(b.entryDate),
        );
        if (sorted.length < 2) continue;

        if (input.window === 'week') {
            const latest = sorted[sorted.length - 1]!;
            if (minToDate && latest.entryDate < minToDate) continue;
            let bestPrior: PulseSourceRow | null = null;
            for (let i = sorted.length - 2; i >= 0; i--) {
                const candidate = sorted[i]!;
                const gap = daysBetween(candidate.entryDate, latest.entryDate);
                if (gap >= 7 && gap <= 14) {
                    bestPrior = candidate;
                    break;
                }
            }
            if (bestPrior) {
                pairs.push({
                    userId,
                    fromCode: bestPrior.code!,
                    toCode: latest.code!,
                    fromDate: bestPrior.entryDate,
                    toDate: latest.entryDate,
                });
            }
            continue;
        }

        // Multi-week window: walk newest-to-oldest stepping non-overlapping pairs so
        // daily users contribute at most one pair per ~7-day cycle.
        let cursorIdx = sorted.length - 1;
        while (cursorIdx > 0) {
            const target = sorted[cursorIdx]!;
            if (minToDate && target.entryDate < minToDate) break;
            let priorIdx = -1;
            for (let j = cursorIdx - 1; j >= 0; j--) {
                const gap = daysBetween(sorted[j]!.entryDate, target.entryDate);
                if (gap >= 7 && (gap <= 14 || input.scope === 'user')) {
                    priorIdx = j;
                    break;
                }
            }
            if (priorIdx === -1) {
                cursorIdx -= 1;
                continue;
            }
            const prior = sorted[priorIdx]!;
            pairs.push({
                userId,
                fromCode: prior.code!,
                toCode: target.code!,
                fromDate: prior.entryDate,
                toDate: target.entryDate,
            });
            cursorIdx = priorIdx;
        }
    }

    return pairs;
}

function hasLeanFilter(leans: PulseLeanFilters): boolean {
    return Boolean(
        leans.rest || leans.feelings || leans.pressure || leans.energy,
    );
}

function matchesLeans(code: string, leans: PulseLeanFilters): boolean {
    if (leans.rest && code[0] !== leans.rest) return false;
    if (leans.feelings && code[1] !== leans.feelings) return false;
    if (leans.pressure && code[2] !== leans.pressure) return false;
    if (leans.energy && code[3] !== leans.energy) return false;
    return true;
}

export function buildDriftFlow(
    rows: PulseSourceRow[],
    input: {
        todayDate: string;
        scope: PulseDriftScope;
        window: PulseDriftWindow;
        dims: readonly PulseDimensionId[];
        leans: PulseLeanFilters;
        minUsers: number;
        demoData: boolean;
    },
): PulseDriftResponse {
    const dims = PULSE_DIMENSIONS.filter((d) => input.dims.includes(d.id)).map(
        (d) => d.id,
    );
    const activeDims: PulseDimensionId[] =
        dims.length > 0 ? dims : ['rest', 'pressure'];

    const windowSequence: PulseDriftWindow[] =
        input.scope === 'clearing' && input.window === 'week'
            ? ['week', '30d', '90d', 'all']
            : [input.window];

    let resolvedWindow: PulseDriftWindow = input.window;
    let basePairs: DriftPair[] = [];

    for (const candidateWindow of windowSequence) {
        const extracted = extractDriftPairs(rows, {
            todayDate: input.todayDate,
            window: candidateWindow,
            scope: input.scope,
        });
        const baseUsers = new Set(extracted.map((p) => p.userId)).size;
        resolvedWindow = candidateWindow;
        basePairs = extracted;
        if (input.scope === 'user' || baseUsers >= input.minUsers) break;
    }

    const leftAxisLabel =
        resolvedWindow === 'week' ? '~7 days ago' : '7 days earlier';
    const rightAxisLabel = resolvedWindow === 'week' ? 'Today' : '7 days later';

    const emptyBase = (
        status: PulseDriftResponse['status'],
        distinctUsers: number,
        totalPairs: number,
    ): PulseDriftResponse => ({
        status,
        demoData: input.demoData,
        scope: input.scope,
        requestedWindow: input.window,
        resolvedWindow,
        leftAxisLabel,
        rightAxisLabel,
        dims: activeDims,
        leans: input.leans,
        minUsers: input.minUsers,
        distinctUsers,
        totalPairs,
        foldedSmallBuckets: false,
        leftNodes: [],
        rightNodes: [],
        ribbons: [],
        latestPair: null,
    });

    const baseDistinctUsers = new Set(basePairs.map((p) => p.userId)).size;
    if (input.scope === 'clearing' && baseDistinctUsers < input.minUsers) {
        return emptyBase('insufficient', baseDistinctUsers, basePairs.length);
    }
    if (basePairs.length === 0) {
        return emptyBase('empty', baseDistinctUsers, 0);
    }

    const filtered = basePairs.filter((p) =>
        matchesLeans(p.fromCode, input.leans),
    );
    const distinctUsers = new Set(filtered.map((p) => p.userId)).size;

    if (input.scope === 'clearing' && distinctUsers < input.minUsers) {
        return emptyBase('filtered-too-narrow', distinctUsers, filtered.length);
    }
    if (filtered.length === 0) {
        return emptyBase('empty', distinctUsers, 0);
    }

    // Identify latest pair for user scope highlighting.
    let latestRaw: DriftPair | null = null;
    if (input.scope === 'user') {
        for (const p of filtered) {
            if (
                !latestRaw ||
                p.toDate > latestRaw.toDate ||
                (p.toDate === latestRaw.toDate &&
                    p.fromDate > latestRaw.fromDate)
            ) {
                latestRaw = p;
            }
        }
    }

    const leftKeyOf = (p: DriftPair) => driftStateKey(p.fromCode, activeDims);
    const rightKeyOf = (p: DriftPair) => driftStateKey(p.toCode, activeDims);
    const countBy = (
        pairs: DriftPair[],
        keyOf: (p: DriftPair) => string,
    ): { pairs: Map<string, number>; users: Map<string, Set<string>> } => {
        const pairCounts = new Map<string, number>();
        const users = new Map<string, Set<string>>();
        for (const p of pairs) {
            const k = keyOf(p);
            pairCounts.set(k, (pairCounts.get(k) || 0) + 1);
            const set = users.get(k);
            if (set) set.add(p.userId);
            else users.set(k, new Set([p.userId]));
        }
        return { pairs: pairCounts, users };
    };
    const rawLeft = countBy(filtered, leftKeyOf);
    const rawRight = countBy(filtered, rightKeyOf);

    // Shared (Clearing) flows never show a node or ribbon describing fewer than
    // cellMinUsers distinct people. With 3-4 dimensions, tiny cells also fold
    // into "OTHER" to keep the chart readable.
    const cellMinUsers =
        input.scope === 'clearing'
            ? Math.min(input.minUsers, PULSE_MIN_CELL_USERS)
            : 0;
    const foldThreshold =
        input.scope === 'clearing' && activeDims.length >= 3
            ? Math.max(4, Math.floor(filtered.length * 0.04))
            : 0;
    let foldedSmallBuckets = false;
    const folder =
        (raw: ReturnType<typeof countBy>) =>
        (k: string): string => {
            const tooFewPairs =
                foldThreshold > 0 && (raw.pairs.get(k) || 0) < foldThreshold;
            const tooFewUsers = (raw.users.get(k)?.size || 0) < cellMinUsers;
            if (tooFewPairs || tooFewUsers) {
                foldedSmallBuckets = true;
                return 'OTHER';
            }
            return k;
        };
    const mapLeft = folder(rawLeft);
    const mapRight = folder(rawRight);

    const flowUsers = new Map<string, Set<string>>();
    for (const p of filtered) {
        const fk = `${mapLeft(leftKeyOf(p))}|${mapRight(rightKeyOf(p))}`;
        const set = flowUsers.get(fk);
        if (set) set.add(p.userId);
        else flowUsers.set(fk, new Set([p.userId]));
    }
    // Drop ribbons (including any OTHER flow) that still describe too few
    // people, so node counts only ever sum what is shown.
    const visible = filtered.filter((p) => {
        const fk = `${mapLeft(leftKeyOf(p))}|${mapRight(rightKeyOf(p))}`;
        if ((flowUsers.get(fk)?.size || 0) >= cellMinUsers) return true;
        foldedSmallBuckets = true;
        return false;
    });
    if (visible.length === 0) {
        return emptyBase(
            hasLeanFilter(input.leans) ? 'filtered-too-narrow' : 'insufficient',
            distinctUsers,
            0,
        );
    }

    const leftCounts = new Map<string, number>();
    const rightCounts = new Map<string, number>();
    const flowCounts = new Map<string, number>();
    let latestRibbonKey: string | null = null;

    for (const p of visible) {
        const lk = mapLeft(leftKeyOf(p));
        const rk = mapRight(rightKeyOf(p));
        leftCounts.set(lk, (leftCounts.get(lk) || 0) + 1);
        rightCounts.set(rk, (rightCounts.get(rk) || 0) + 1);
        const fk = `${lk}|${rk}`;
        flowCounts.set(fk, (flowCounts.get(fk) || 0) + 1);
        if (latestRaw && p === latestRaw) {
            latestRibbonKey = fk;
        }
    }

    const total = visible.length;
    const sortNodes = (map: Map<string, number>): PulseDriftNode[] =>
        [...map.entries()]
            .sort((a, b) => {
                if (a[0] === 'OTHER') return 1;
                if (b[0] === 'OTHER') return -1;
                return b[1] - a[1] || a[0].localeCompare(b[0]);
            })
            .map(([id, count]) => ({
                id,
                label: driftStateLabel(id, activeDims),
                count,
                sharePct: Math.round((count / total) * 100),
            }));

    const leftNodes = sortNodes(leftCounts);
    const rightNodes = sortNodes(rightCounts);

    const ribbons: PulseDriftRibbon[] = [];
    for (const ln of leftNodes) {
        for (const rn of rightNodes) {
            const fk = `${ln.id}|${rn.id}`;
            const count = flowCounts.get(fk);
            if (!count) continue;
            ribbons.push({
                from: ln.id,
                to: rn.id,
                count,
                shareOfFromPct: Math.round((count / ln.count) * 100),
                shareOfTotalPct: Math.round((count / total) * 100),
                isLatest: fk === latestRibbonKey,
            });
        }
    }

    return {
        status: 'ready',
        demoData: input.demoData,
        scope: input.scope,
        requestedWindow: input.window,
        resolvedWindow,
        leftAxisLabel,
        rightAxisLabel,
        dims: activeDims,
        leans: input.leans,
        minUsers: input.minUsers,
        distinctUsers,
        totalPairs: total,
        foldedSmallBuckets,
        leftNodes,
        rightNodes,
        ribbons,
        latestPair: latestRaw
            ? {
                  from: mapLeft(leftKeyOf(latestRaw)),
                  to: mapRight(rightKeyOf(latestRaw)),
                  fromDate: latestRaw.fromDate,
                  toDate: latestRaw.toDate,
              }
            : null,
    };
}

export function buildPersonalTieIn(
    userLatest: Reflection | null,
    topForms: Array<{ code: string; name: string; sharePct: number }>,
    allFormShares: Map<string, number>,
    windowLabel: '7d' | '30d' | '90d',
): string | null {
    const code = userLatest?.result.code;
    if (!code || !MIMU_FORM_NAMES[code]) return null;
    const share = allFormShares.get(code) ?? 0;
    const name = `${MIMU_FORM_NAMES[code]} Mimu`;
    const period =
        windowLabel === '7d'
            ? 'this week'
            : windowLabel === '30d'
              ? 'this month'
              : 'recently';
    if (topForms[0]?.code === code) {
        return `You checked in as ${name}, the most common form in the clearing ${period} (${share}%).`;
    }
    if (share >= 8) {
        return `You and ${share}% of people in the clearing share ${name} ${period}.`;
    }
    if (share > 0) {
        return `You checked in as ${name} (${share}% of the clearing ${period}), a quieter sighting lately.`;
    }
    return `You checked in as ${name}, adding a unique note to the clearing ${period}.`;
}

export function computeSummaryAndOverviewInput(
    rows: PulseSourceRow[],
    userLatest: Reflection | null,
    input: {
        todayDate: string;
        preferredWindow?: '7d' | '30d' | '90d';
        minUsers: number;
    },
): {
    summary: PulseResponse['summary'];
    overviewInput: PulseOverviewInput | null;
} {
    const order: Array<{ label: '7d' | '30d' | '90d'; days: number }> =
        input.preferredWindow === '30d'
            ? [
                  { label: '30d', days: 30 },
                  { label: '90d', days: 90 },
              ]
            : input.preferredWindow === '90d'
              ? [{ label: '90d', days: 90 }]
              : [
                    { label: '7d', days: 7 },
                    { label: '30d', days: 30 },
                    { label: '90d', days: 90 },
                ];

    let chosenLabel: '7d' | '30d' | '90d' = order[0]!.label;
    let inWindow: PulseSourceRow[] = [];
    let deduped: PulseSourceRow[] = [];

    for (const w of order) {
        const startDate = addDays(input.todayDate, -(w.days - 1));
        const filtered = rows.filter(
            (r) =>
                r.entryDate >= startDate &&
                r.entryDate <= input.todayDate &&
                validFormCode(r.code),
        );
        const perUser = latestPerUser(filtered);
        chosenLabel = w.label;
        inWindow = filtered;
        deduped = perUser;
        if (perUser.length >= input.minUsers) break;
    }

    if (deduped.length < input.minUsers) {
        return {
            summary: {
                status: 'insufficient',
                windowLabel: chosenLabel,
                distinctUsers: deduped.length,
                entries: inWindow.length,
                topForms: [],
                axisSplits: null,
                personalTieIn: null,
            },
            overviewInput: null,
        };
    }

    const totalUsers = deduped.length;
    const formCounts = new Map<string, number>();
    let rCount = 0,
        pCount = 0,
        cCount = 0,
        eCount = 0;

    for (const row of deduped) {
        const code = row.code!;
        formCounts.set(code, (formCounts.get(code) || 0) + 1);
        if (code[0] === 'R') rCount++;
        if (code[1] === 'P') pCount++;
        if (code[2] === 'C') cCount++;
        if (code[3] === 'E') eCount++;
    }

    const allFormShares = new Map<string, number>();
    for (const [code, count] of formCounts) {
        allFormShares.set(code, Math.round((count / totalUsers) * 100));
    }

    const topForms = [...formCounts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 3)
        .map(([code, count]) => ({
            code,
            name: `${MIMU_FORM_NAMES[code] || code} Mimu`,
            sharePct: Math.round((count / totalUsers) * 100),
        }));

    const axisSplits = {
        rested: Math.round((rCount / totalUsers) * 100),
        positive: Math.round((pCount / totalUsers) * 100),
        calm: Math.round((cCount / totalUsers) * 100),
        energized: Math.round((eCount / totalUsers) * 100),
    };

    // Context pairing highlight (observational): F -> E, M -> C, A -> P.
    const contextPairs: Array<{
        pos: number;
        ctxLetter: string;
        dimPos: number;
        dimLetter: string;
        label: string;
    }> = [
        {
            pos: 1,
            ctxLetter: 'F',
            dimPos: 3,
            dimLetter: 'E',
            label: 'steady meals and drinks paired with Energized',
        },
        {
            pos: 0,
            ctxLetter: 'M',
            dimPos: 2,
            dimLetter: 'C',
            label: 'movement fitting in paired with Calm',
        },
        {
            pos: 2,
            ctxLetter: 'A',
            dimPos: 1,
            dimLetter: 'P',
            label: 'steady basics and access paired with Positive',
        },
    ];
    let topContextLink: string | null = null;
    let bestRatio = 1.15;
    for (const cp of contextPairs) {
        let withN = 0,
            withHit = 0,
            withoutN = 0,
            withoutHit = 0;
        for (const r of inWindow) {
            if (!r.contextCode || r.contextCode.length < 3 || !r.code) continue;
            const hasCtx = r.contextCode[cp.pos] === cp.ctxLetter;
            const hasDim = r.code[cp.dimPos] === cp.dimLetter;
            if (hasCtx) {
                withN++;
                if (hasDim) withHit++;
            } else {
                withoutN++;
                if (hasDim) withoutHit++;
            }
        }
        if (withN >= 5 && withoutN >= 5) {
            const pWith = withHit / withN;
            const pWithout = withoutHit / withoutN;
            const ratio = pWithout > 0 ? pWith / pWithout : 0;
            if (ratio > bestRatio) {
                bestRatio = ratio;
                topContextLink = `${cp.label} (${round1(ratio)}x more often)`;
            }
        }
    }

    // Weekday heaviest/lightest calm day.
    const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const byDow = Array.from({ length: 7 }, () => ({ total: 0, calm: 0 }));
    for (const r of inWindow) {
        const dow = new Date(`${r.entryDate}T00:00:00Z`).getUTCDay();
        byDow[dow]!.total++;
        if (r.code?.[2] === 'C') byDow[dow]!.calm++;
    }
    const dowRates = byDow
        .map((b, i) => ({
            day: DOW[i]!,
            total: b.total,
            rate: b.total >= 5 ? b.calm / b.total : null,
        }))
        .filter((d) => d.rate !== null);
    let heaviest: string | null = null;
    let lightest: string | null = null;
    if (dowRates.length >= 2) {
        dowRates.sort((a, b) => a.rate! - b.rate!);
        heaviest = dowRates[0]!.day;
        lightest = dowRates[dowRates.length - 1]!.day;
    }

    // 7-day drift highlight for Sleepy & Tense -> Calm recovery.
    const drift = buildDriftFlow(rows, {
        todayDate: input.todayDate,
        scope: 'clearing',
        window: 'week',
        dims: ['rest', 'pressure'],
        leans: { rest: 'S', feelings: null, pressure: 'T', energy: null },
        minUsers: input.minUsers,
        demoData: false,
    });
    let driftHighlight: string | null = null;
    if (drift.status === 'ready') {
        const calmPairs = drift.ribbons
            .filter((r) => r.to.endsWith('C'))
            .reduce((acc, r) => acc + r.count, 0);
        const calmPct = Math.round((calmPairs / drift.totalPairs) * 100);
        driftHighlight = `${calmPct}% of Sleepy and Tense check-ins shifted to Calm a week later`;
    }

    return {
        summary: {
            status: 'ready',
            windowLabel: chosenLabel,
            distinctUsers: totalUsers,
            entries: inWindow.length,
            topForms,
            axisSplits,
            personalTieIn: buildPersonalTieIn(
                userLatest,
                topForms,
                allFormShares,
                chosenLabel,
            ),
        },
        overviewInput: {
            windowLabel: chosenLabel,
            distinctUsers: totalUsers,
            entries: inWindow.length,
            topForms,
            axisSplits,
            peakDay: { heaviest, lightest },
            topContextLink,
            driftHighlight,
        },
    };
}

export function buildPulseResponse(
    rows: PulseSourceRow[],
    userLatest: Reflection | null,
    input: {
        todayDate: string;
        updatedAt: string;
        window: PulseWaveWindow;
        releaseKind: PulseReleaseKind;
        minUsers: number;
        demoData: boolean;
    },
): PulseResponse {
    const wave = buildWeatherWave(rows, {
        todayDate: input.todayDate,
        window: input.window,
        releaseKind: input.releaseKind,
        minUsers: input.minUsers,
    });
    const radar = buildRadarSnapshot(rows, userLatest, {
        todayDate: input.todayDate,
        releaseKind: input.releaseKind,
        minUsers: input.minUsers,
    });
    const { summary } = computeSummaryAndOverviewInput(rows, userLatest, {
        todayDate: input.todayDate,
        minUsers: input.minUsers,
    });
    return {
        demoData: input.demoData,
        minUsers: input.minUsers,
        updatedAt: input.updatedAt,
        wave,
        radar,
        summary,
    };
}
