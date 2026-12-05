import { z } from 'zod';
import { orientedTScore, type ScoreOrientation } from './dimensions';

export const PULSE_MIN_USERS = 10;
/** Fewest distinct people a shared drift node or ribbon may describe. */
export const PULSE_MIN_CELL_USERS = 5;

export const PulseDimensionIdSchema = z.enum([
    'rest',
    'feelings',
    'pressure',
    'energy',
]);
export type PulseDimensionId = z.infer<typeof PulseDimensionIdSchema>;

export const PulseReleaseKindSchema = z.enum(['adult', 'pediatric']);
export type PulseReleaseKind = z.infer<typeof PulseReleaseKindSchema>;

export const PulseWaveWindowSchema = z.enum(['14d', '30d', '90d']);
export type PulseWaveWindow = z.infer<typeof PulseWaveWindowSchema>;

export const PulseDriftScopeSchema = z.enum(['clearing', 'user']);
export type PulseDriftScope = z.infer<typeof PulseDriftScopeSchema>;

export const PulseDriftWindowSchema = z.enum(['week', '30d', '90d', 'all']);
export type PulseDriftWindow = z.infer<typeof PulseDriftWindowSchema>;

export const PulseDemoModeSchema = z.enum(['true', 'false', 'auto']);
export type PulseDemoMode = z.infer<typeof PulseDemoModeSchema>;

export type PulseDimensionMeta = {
    id: PulseDimensionId;
    index: 0 | 1 | 2 | 3;
    label: string;
    wellnessLabel: string;
    highLetter: string;
    highLabel: string;
    lowLetter: string;
    lowLabel: string;
};

/**
 * Ordered core Mimu dimensions matching the 4-letter form code positions.
 * "highLetter" is the calmer / rested / positive / energized pole for UI labels.
 */
export const PULSE_DIMENSIONS: readonly PulseDimensionMeta[] = [
    {
        id: 'rest',
        index: 0,
        label: 'Rest',
        wellnessLabel: 'Rested',
        highLetter: 'R',
        highLabel: 'Rested',
        lowLetter: 'S',
        lowLabel: 'Sleepy',
    },
    {
        id: 'feelings',
        index: 1,
        label: 'Feelings',
        wellnessLabel: 'Positive',
        highLetter: 'P',
        highLabel: 'Positive',
        lowLetter: 'L',
        lowLabel: 'Low',
    },
    {
        id: 'pressure',
        index: 2,
        label: 'Pressure',
        wellnessLabel: 'Calm',
        highLetter: 'C',
        highLabel: 'Calm',
        lowLetter: 'T',
        lowLabel: 'Tense',
    },
    {
        id: 'energy',
        index: 3,
        label: 'Energy',
        wellnessLabel: 'Energized',
        highLetter: 'E',
        highLabel: 'Energized',
        lowLetter: 'D',
        lowLabel: 'Drained',
    },
] as const;

export const MIMU_FORM_NAMES: Readonly<Record<string, string>> = {
    RPCE: 'Sunny',
    RPCD: 'Cozy',
    RPTE: 'Zippy',
    RPTD: 'Flicker',
    RLCE: 'Ripple',
    RLCD: 'Misty',
    RLTE: 'Ember',
    RLTD: 'Rainy',
    SPCE: 'Firefly',
    SPCD: 'Sleepy',
    SPTE: 'Sparky',
    SPTD: 'Lantern',
    SLCE: 'Moonbeam',
    SLCD: 'Cloudy',
    SLTE: 'Gusty',
    SLTD: 'Stormy',
};

/**
 * Maps a PROMIS T-score so higher values always point toward the wellness pole:
 * Rested (R), Positive (P), Calm (C), and Energized (E).
 */
export function pulseWellnessTScore(
    id: PulseDimensionId,
    tScore: number,
    orientation?: ScoreOrientation,
): number {
    const resolved: ScoreOrientation =
        orientation ?? (id === 'pressure' ? 'high' : 'low');
    const oriented = orientedTScore(tScore, resolved);
    // For pressure, DIMENSION_HIGH_LETTER is 'T' (Tense), so invert for Calm (C).
    return id === 'pressure' ? 100 - oriented : oriented;
}

export function driftStateKey(
    code: string,
    dims: readonly PulseDimensionId[],
): string {
    return dims
        .map((id) => {
            const meta = PULSE_DIMENSIONS.find((d) => d.id === id);
            return meta ? code[meta.index] || '?' : '?';
        })
        .join('');
}

export function driftStateLabel(
    key: string,
    dims: readonly PulseDimensionId[],
): string {
    if (key === 'OTHER') return 'Other forms';
    if (dims.length === 4 && MIMU_FORM_NAMES[key]) {
        return `${MIMU_FORM_NAMES[key]} (${key})`;
    }
    const words = dims.map((id, pos) => {
        const meta = PULSE_DIMENSIONS.find((d) => d.id === id)!;
        return key[pos] === meta.highLetter ? meta.highLabel : meta.lowLabel;
    });
    if (dims.length === 1) return `${words[0]} (${key})`;
    if (dims.length === 2) return `${words[0]} & ${words[1]}`;
    return `${words.map((w) => w.slice(0, 4)).join('/')} (${key})`;
}

export const PulseTraitScoresSchema = z
    .object({
        rest: z.number(),
        feelings: z.number(),
        pressure: z.number(),
        energy: z.number(),
    })
    .strict();
export type PulseTraitScores = z.infer<typeof PulseTraitScoresSchema>;

export const PulseWavePointSchema = z
    .object({
        date: z.string(),
        rest: z.number().nullable(),
        feelings: z.number().nullable(),
        pressure: z.number().nullable(),
        energy: z.number().nullable(),
        entries: z.number().int().nonnegative(),
    })
    .strict();
export type PulseWavePoint = z.infer<typeof PulseWavePointSchema>;

export const PulseWaveSchema = z
    .object({
        status: z.enum(['ready', 'insufficient']),
        window: PulseWaveWindowSchema,
        releaseKind: PulseReleaseKindSchema,
        smoothingDays: z.number().int().positive(),
        distinctUsers: z.number().int().nonnegative(),
        totalEntries: z.number().int().nonnegative(),
        points: z.array(PulseWavePointSchema),
    })
    .strict();
export type PulseWave = z.infer<typeof PulseWaveSchema>;

export const PulseRadarSchema = z
    .object({
        status: z.enum(['ready', 'insufficient']),
        windowLabel: z.enum(['7d', '30d', '90d']),
        releaseKind: PulseReleaseKindSchema,
        distinctUsers: z.number().int().nonnegative(),
        clearing: PulseTraitScoresSchema.nullable(),
        user: z
            .object({
                entryDate: z.string(),
                code: z.string().nullable(),
                name: z.string(),
                scores: PulseTraitScoresSchema,
            })
            .strict()
            .nullable(),
    })
    .strict();
export type PulseRadar = z.infer<typeof PulseRadarSchema>;

export const PulseFormShareSchema = z
    .object({
        code: z.string(),
        name: z.string(),
        sharePct: z.number().min(0).max(100),
    })
    .strict();

export const PulseAxisSplitsSchema = z
    .object({
        rested: z.number().min(0).max(100),
        positive: z.number().min(0).max(100),
        calm: z.number().min(0).max(100),
        energized: z.number().min(0).max(100),
    })
    .strict();

export const PulseSummaryStatsSchema = z
    .object({
        status: z.enum(['ready', 'insufficient']),
        windowLabel: z.enum(['7d', '30d', '90d']),
        distinctUsers: z.number().int().nonnegative(),
        entries: z.number().int().nonnegative(),
        topForms: z.array(PulseFormShareSchema),
        axisSplits: PulseAxisSplitsSchema.nullable(),
        personalTieIn: z.string().nullable(),
    })
    .strict();

export const PulseResponseSchema = z
    .object({
        demoData: z.boolean(),
        minUsers: z.number().int().positive(),
        updatedAt: z.string(),
        wave: PulseWaveSchema,
        radar: PulseRadarSchema,
        summary: PulseSummaryStatsSchema,
    })
    .strict();
export type PulseResponse = z.infer<typeof PulseResponseSchema>;

export const PulseDriftNodeSchema = z
    .object({
        id: z.string(),
        label: z.string(),
        count: z.number().int().nonnegative(),
        sharePct: z.number().min(0).max(100),
    })
    .strict();
export type PulseDriftNode = z.infer<typeof PulseDriftNodeSchema>;

export const PulseDriftRibbonSchema = z
    .object({
        from: z.string(),
        to: z.string(),
        count: z.number().int().positive(),
        shareOfFromPct: z.number().min(0).max(100),
        shareOfTotalPct: z.number().min(0).max(100),
        isLatest: z.boolean(),
    })
    .strict();
export type PulseDriftRibbon = z.infer<typeof PulseDriftRibbonSchema>;

export const PulseLeanFiltersSchema = z
    .object({
        rest: z.enum(['R', 'S']).nullable().default(null),
        feelings: z.enum(['P', 'L']).nullable().default(null),
        pressure: z.enum(['C', 'T']).nullable().default(null),
        energy: z.enum(['E', 'D']).nullable().default(null),
    })
    .strict();
export type PulseLeanFilters = z.infer<typeof PulseLeanFiltersSchema>;

export const PulseDriftResponseSchema = z
    .object({
        status: z.enum([
            'ready',
            'insufficient',
            'filtered-too-narrow',
            'unauthenticated',
            'empty',
        ]),
        demoData: z.boolean(),
        scope: PulseDriftScopeSchema,
        requestedWindow: PulseDriftWindowSchema,
        resolvedWindow: PulseDriftWindowSchema,
        leftAxisLabel: z.string(),
        rightAxisLabel: z.string(),
        dims: z.array(PulseDimensionIdSchema).min(1).max(4),
        leans: PulseLeanFiltersSchema,
        minUsers: z.number().int().positive(),
        distinctUsers: z.number().int().nonnegative(),
        totalPairs: z.number().int().nonnegative(),
        foldedSmallBuckets: z.boolean(),
        leftNodes: z.array(PulseDriftNodeSchema),
        rightNodes: z.array(PulseDriftNodeSchema),
        ribbons: z.array(PulseDriftRibbonSchema),
        latestPair: z
            .object({
                from: z.string(),
                to: z.string(),
                fromDate: z.string(),
                toDate: z.string(),
            })
            .strict()
            .nullable(),
    })
    .strict();
export type PulseDriftResponse = z.infer<typeof PulseDriftResponseSchema>;

export const PulseOverviewHighlightSchema = z
    .object({
        tag: z.string().min(1).max(40),
        text: z.string().min(1).max(220),
    })
    .strict();

export const PulseOverviewResponseSchema = z
    .object({
        status: z.enum(['ready', 'insufficient']),
        source: z.enum(['ai', 'fallback']).nullable(),
        demoData: z.boolean(),
        windowLabel: z.enum(['7d', '30d', '90d']),
        updatedAt: z.string(),
        distinctUsers: z.number().int().nonnegative(),
        entries: z.number().int().nonnegative(),
        headline: z.string().nullable(),
        summary: z.string().nullable(),
        highlights: z.array(PulseOverviewHighlightSchema),
        gentleLine: z.string().nullable(),
        personalTieIn: z.string().nullable(),
    })
    .strict();
export type PulseOverviewResponse = z.infer<typeof PulseOverviewResponseSchema>;
