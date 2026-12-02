import { z } from 'zod';
import {
    CategorySchema,
    ChoiceSchema,
    QuestionSchema,
    ArtworkSchema,
    ReferenceEntrySchema,
} from '../../shared/contracts.ts';

const ReleaseChoiceSchema = ChoiceSchema.extend({
    id: z.string().min(1),
    label: z.string().min(1),
    percentage: z.number().finite().min(0).max(100).nullable().optional(),
    score: z.number().int().nullable().optional(),
}).superRefine((choice, ctx) => {
    const hasPct =
        choice.percentage !== undefined && choice.percentage !== null;
    const hasScore = choice.score !== undefined && choice.score !== null;
    if (choice.kind === 'not-sure') {
        if (hasPct || hasScore)
            ctx.addIssue({
                code: 'custom',
                message: 'Only scored choices may have a percentage or score.',
            });
        return;
    }
    if (hasPct === hasScore)
        ctx.addIssue({
            code: 'custom',
            message:
                'Each scored choice must declare either percentage or score.',
        });
});

export const QuestionsFileSchema = z
    .object({
        schemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]),
        id: z.string(),
        version: z.string(),
        categories: z.array(CategorySchema).min(1),
        questions: z
            .array(
                QuestionSchema.omit({ choices: true })
                    .extend({
                        weight: z.number().finite().nonnegative().default(1),
                        scoring: z.string().min(1).optional(),
                        choices: z.array(ReleaseChoiceSchema).min(2),
                    })
                    .strict(),
            )
            .min(1),
    })
    .strict()
    .superRefine((document, ctx) => {
        document.questions.forEach((question, index) => {
            if (document.schemaVersion === 2 && !question.help?.trim()) {
                ctx.addIssue({
                    code: 'custom',
                    path: ['questions', index, 'help'],
                    message: 'Question explanations are required.',
                });
            }
            const notSureCount = question.choices.filter(
                (c) => c.kind === 'not-sure',
            ).length;
            const scoredCount = question.choices.length - notSureCount;
            if (document.schemaVersion === 1 || document.schemaVersion === 2) {
                if (question.choices.length !== 6 || notSureCount !== 1) {
                    ctx.addIssue({
                        code: 'custom',
                        path: ['questions', index, 'choices'],
                        message:
                            'Each question requires five numeric choices and Not sure.',
                    });
                }
                return;
            }
            const allowNotSure = question.allowNotSure ?? notSureCount > 0;
            if (allowNotSure) {
                if (scoredCount !== 5 || notSureCount !== 1) {
                    ctx.addIssue({
                        code: 'custom',
                        path: ['questions', index, 'choices'],
                        message:
                            'Questions allowing Not sure require five scored choices and one Not sure choice.',
                    });
                }
            } else if (scoredCount !== 5 || notSureCount !== 0) {
                ctx.addIssue({
                    code: 'custom',
                    path: ['questions', index, 'choices'],
                    message:
                        'Required questions require five scored choices and no Not sure choice.',
                });
            }
        });
    });

const WeightedMeanBandSchema = z
    .object({
        min: z.number().min(0).max(100),
        max: z.number().min(0).max(100),
        maxInclusive: z.boolean(),
        letter: z.string().regex(/^[A-Z]$/),
    })
    .strict();

const WeightedMeanDimensionBase = {
    id: z.string(),
    label: z.string(),
    questionIds: z.array(z.string()).min(1),
    bands: z.array(WeightedMeanBandSchema).length(2),
};

const WeightedMeanLegacyDimensionSchema = z
    .object({
        ...WeightedMeanDimensionBase,
        method: z.literal('weighted-mean'),
    })
    .strict();

const WeightedMeanV1DimensionSchema = z
    .object({
        ...WeightedMeanDimensionBase,
        method: z.literal('weighted-mean@1'),
    })
    .strict();

export const NormBandSchema = z
    .object({
        min: z.number().finite().nullable(),
        max: z.number().finite().nullable(),
        maxInclusive: z.boolean(),
        label: z.string().min(1),
    })
    .strict();

export const PromisSumTDimensionSchema = z
    .object({
        id: z.string(),
        label: z.string(),
        method: z.literal('promis-sum-t@1'),
        questionIds: z.array(z.string()).min(1),
        instrument: z.string().min(1),
        tableVersion: z.string().min(1),
        direction: z.enum(['higher-worse', 'higher-better']),
        rawToT: z.record(
            z.string().regex(/^-?\d+$/),
            z.tuple([z.number().finite(), z.number().finite().nonnegative()]),
        ),
        letterCut: z.number().finite(),
        letters: z.tuple([
            z.string().regex(/^[A-Z]$/),
            z.string().regex(/^[A-Z]$/),
        ]),
        normBands: z.array(NormBandSchema).default([]),
    })
    .strict();

export const FormDimensionRuleSchema = z.discriminatedUnion('method', [
    WeightedMeanLegacyDimensionSchema,
    WeightedMeanV1DimensionSchema,
    PromisSumTDimensionSchema,
]);

export const FormRulesSchema = z
    .object({
        version: z.string(),
        disclosure: z.string().min(1),
        dimensions: z.array(FormDimensionRuleSchema).length(4),
    })
    .strict();

export const BodyRulesSchema = z
    .object({
        version: z.string(),
        ageMethod: z.literal('date-of-birth'),
        daysPerMonth: z.number().positive(),
        supportedAgeYears: z.tuple([z.number().int(), z.number().int()]),
        lowerZ: z.number(),
        upperZ: z.number(),
        below: z.enum(['slender', 'medium', 'fuller']),
        within: z.enum(['slender', 'medium', 'fuller']),
        above: z.enum(['slender', 'medium', 'fuller']),
        fallback: z.enum(['slender', 'medium', 'fuller']),
        referenceId: z.string(),
    })
    .strict();

const ContextBandSchema = WeightedMeanBandSchema.extend({
    label: z.string().min(1),
});

export const ContextDimensionRuleSchema = z
    .object({
        id: z.string(),
        label: z.string(),
        method: z.union([
            z.literal('weighted-mean'),
            z.literal('weighted-mean@1'),
        ]),
        questionIds: z.array(z.string()).min(1),
        minimumAnswered: z.number().int().positive(),
        hideScore: z.boolean().optional(),
        bands: z.array(ContextBandSchema).length(2),
    })
    .strict();

export const ContextRulesSchema = z
    .object({
        version: z.string(),
        disclosure: z.string().min(1),
        hideScore: z.boolean().default(false),
        dimensions: z.array(ContextDimensionRuleSchema).length(3),
    })
    .strict();

export const ReferencesFileSchema = z
    .object({
        version: z.string().min(1),
        placeholder: z.boolean().default(false),
        notice: z.string().nullable().default(null),
        ageRange: z.string().nullable().default(null),
        scoringNotes: z.array(z.string().min(1)).default([]),
        entries: z.array(ReferenceEntrySchema).default([]),
    })
    .strict();

const AssetSchema = ArtworkSchema.omit({ url: true })
    .extend({ file: z.string().regex(/^[a-zA-Z0-9/_.-]+$/) })
    .strict();

export const FormsFileSchema = z
    .object({
        version: z.string(),
        artVersion: z.string(),
        unassigned: AssetSchema,
        forms: z
            .array(
                z
                    .object({
                        code: z.string().regex(/^[A-Z]{4}$/),
                        name: z.string(),
                        description: z.string(),
                        traits: z.array(
                            z
                                .object({
                                    label: z.string(),
                                    value: z.string(),
                                })
                                .strict(),
                        ),
                        artwork: z
                            .object({
                                slender: AssetSchema,
                                medium: AssetSchema,
                                fuller: AssetSchema,
                            })
                            .strict(),
                    })
                    .strict(),
            )
            .length(16),
    })
    .strict();

export const ReferenceSchema = z
    .object({
        id: z.string(),
        source: z.string().url(),
        version: z.string(),
        tables: z
            .object({
                female: z.array(
                    z.tuple([
                        z.number(),
                        z.number(),
                        z.number().positive(),
                        z.number().positive(),
                    ]),
                ),
                male: z.array(
                    z.tuple([
                        z.number(),
                        z.number(),
                        z.number().positive(),
                        z.number().positive(),
                    ]),
                ),
            })
            .strict(),
    })
    .strict();

export const ManifestSchema = z
    .object({
        schemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]),
        releaseId: z.string().regex(/^[a-z0-9][a-z0-9.-]*$/),
        documents: z.record(
            z.string(),
            z
                .object({
                    file: z.string().regex(/^[a-z0-9.-]+\.json$/),
                    sha256: z.string(),
                })
                .strict(),
        ),
        assets: z.record(z.string(), z.string()),
    })
    .strict();

export type QuestionsFile = z.infer<typeof QuestionsFileSchema>;
export type ReleaseQuestion = QuestionsFile['questions'][number];
export type FormDimensionRule = z.infer<typeof FormDimensionRuleSchema>;
export type PromisSumTDimensionRule = z.infer<typeof PromisSumTDimensionSchema>;
export type ContextDimensionRule = z.infer<typeof ContextDimensionRuleSchema>;
export type FormRules = z.infer<typeof FormRulesSchema>;
export type ContextRules = z.infer<typeof ContextRulesSchema>;
export type ReferencesFile = z.infer<typeof ReferencesFileSchema>;
export type BodyRules = z.infer<typeof BodyRulesSchema>;
export type FormsFile = z.infer<typeof FormsFileSchema>;
export type Reference = z.infer<typeof ReferenceSchema>;
export type Manifest = z.infer<typeof ManifestSchema>;
export type Release = {
    manifest: Manifest;
    questions: QuestionsFile;
    rules: FormRules;
    bodyRules: BodyRules;
    forms: FormsFile;
    reference: Reference;
    context?: ContextRules;
    references?: ReferencesFile;
};
export type ReleaseTarget =
    | { kind: 'single'; release: Release }
    | { kind: 'pair'; id: string; pediatric: Release; adult: Release };
