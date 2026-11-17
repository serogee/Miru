import { z } from 'zod';
import {
    CategorySchema,
    QuestionSchema,
    ArtworkSchema,
} from '../../shared/contracts.ts';

const NumericChoice = z
    .object({
        id: z.string().min(1),
        label: z.string().min(1),
        kind: z.enum(['frequency', 'not-sure']),
        percentage: z.number().finite().min(0).max(100).nullable(),
    })
    .strict()
    .superRefine((choice, ctx) => {
        if ((choice.kind === 'not-sure') !== (choice.percentage === null))
            ctx.addIssue({
                code: 'custom',
                message: 'Only Not sure may have a null percentage.',
            });
    });
export const QuestionsFileSchema = z
    .object({
        schemaVersion: z.union([z.literal(1), z.literal(2)]),
        id: z.string(),
        version: z.string(),
        categories: z.array(CategorySchema).min(1),
        questions: z
            .array(
                QuestionSchema.omit({ choices: true })
                    .extend({
                        weight: z.number().finite().nonnegative(),
                        choices: z.array(NumericChoice).length(6),
                    })
                    .strict(),
            )
            .min(1),
    })
    .strict()
    .superRefine((document, ctx) => {
        if (document.schemaVersion === 2)
            document.questions.forEach((question, index) => {
                if (!question.help?.trim())
                    ctx.addIssue({
                        code: 'custom',
                        path: ['questions', index, 'help'],
                        message: 'Question explanations are required.',
                    });
            });
    });
export const FormRulesSchema = z
    .object({
        version: z.string(),
        disclosure: z.string().min(1),
        dimensions: z
            .array(
                z
                    .object({
                        id: z.string(),
                        label: z.string(),
                        method: z.literal('weighted-mean'),
                        questionIds: z.array(z.string()).min(1),
                        bands: z
                            .array(
                                z
                                    .object({
                                        min: z.number().min(0).max(100),
                                        max: z.number().min(0).max(100),
                                        maxInclusive: z.boolean(),
                                        letter: z.string().regex(/^[A-Z]$/),
                                    })
                                    .strict(),
                            )
                            .length(2),
                    })
                    .strict(),
            )
            .length(4),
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
export const ContextRulesSchema = z
    .object({
        version: z.string(),
        disclosure: z.string().min(1),
        dimensions: z
            .array(
                FormRulesSchema.shape.dimensions.element.extend({
                    minimumAnswered: z.number().int().positive(),
                    bands: z
                        .array(
                            FormRulesSchema.shape.dimensions.element.shape.bands.element.extend(
                                {
                                    label: z.string().min(1),
                                },
                            ),
                        )
                        .length(2),
                }),
            )
            .length(3),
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
        schemaVersion: z.union([z.literal(1), z.literal(2)]),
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
export type FormRules = z.infer<typeof FormRulesSchema>;
export type ContextRules = z.infer<typeof ContextRulesSchema>;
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
};
