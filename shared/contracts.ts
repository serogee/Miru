import { z } from 'zod';
import { DEFAULT_REMINDER_TIME, REMINDER_TIME_PATTERN } from './reminder';

export const ChoiceSchema = z
    .object({
        id: z.string(),
        label: z.string(),
        kind: z.enum(['frequency', 'not-sure']),
        subInfo: z.string().trim().min(1).optional(),
    })
    .strict();
export const QuestionSchema = z
    .object({
        id: z.string(),
        categoryId: z.string(),
        stem: z.string().nullable().optional(),
        prompt: z.string(),
        help: z.string().nullable().default(null),
        allowNotSure: z.boolean().optional(),
        referenceId: z.string().nullable().optional(),
        citationText: z.string().nullable().optional(),
        choices: z.array(ChoiceSchema),
    })
    .strict();
export const CategorySchema = z
    .object({
        id: z.string(),
        label: z.string(),
        description: z.string(),
        themeKey: z.string(),
    })
    .strict();
export const ArtworkSchema = z
    .object({
        url: z.string(),
        width: z.number().positive(),
        height: z.number().positive(),
        alt: z.string(),
    })
    .strict();
export const BuildVariantSchema = z.enum(['slender', 'medium', 'fuller']);
/** What the client needs to draw a Mimu with the pixel doll rig. */
export const RigSchema = z
    .object({
        code: z.string().nullable(),
        build: BuildVariantSchema,
        alt: z.string(),
    })
    .strict();
export const ProfileSchema = z
    .object({
        displayName: z.string().trim().max(60),
        dateOfBirth: z.string().nullable(),
        referenceSex: z.enum(['female', 'male']).nullable(),
        height: z
            .discriminatedUnion('unit', [
                z
                    .object({
                        unit: z.literal('cm'),
                        value: z.number().finite().positive(),
                    })
                    .strict(),
                z
                    .object({
                        unit: z.literal('ft-in'),
                        feet: z.number().finite().nonnegative(),
                        inches: z.number().finite().min(0).lt(12),
                    })
                    .strict(),
            ])
            .nullable(),
        weight: z
            .object({
                unit: z.enum(['kg', 'lb']),
                value: z.number().finite().positive(),
            })
            .strict()
            .nullable(),
        measuredOn: z.string().nullable(),
        provenance: z.enum(['measured', 'estimated', 'unknown']),
    })
    .strict();
export const emptyProfile: Profile = {
    displayName: '',
    dateOfBirth: null,
    referenceSex: null,
    height: null,
    weight: null,
    measuredOn: null,
    provenance: 'unknown',
};
/** Body proportions the pixel doll rig can draw; `original` is the default. */
export const BodyProportionSchema = z.enum([
    'original',
    'chibi',
    'lanky',
    'stubby',
    'sprout',
]);
export const ThemeSchema = z.enum(['light', 'mixed', 'dark', 'system']);
export type Theme = z.infer<typeof ThemeSchema>;
export const PreferencesSchema = z
    .object({
        weekStartsOn: z.number().int().min(0).max(6),
        reducedMotion: z.boolean(),
        suggestions: z.boolean(),
        autoAdvance: z.boolean().default(true),
        bodyProportion: BodyProportionSchema.default('original'),
        theme: ThemeSchema.default('mixed'),
        timeZone: z.string().min(1).nullable().default(null),
        reminderEnabled: z.boolean().default(false),
        reminderTime: z
            .string()
            .regex(REMINDER_TIME_PATTERN)
            .default(DEFAULT_REMINDER_TIME),
        shareAnonymousPulse: z.boolean().default(true),
    })
    .strict();
export const AnswerSchema = z
    .object({ questionId: z.string(), choiceId: z.string() })
    .strict();
export const DraftInputSchema = z
    .object({
        answers: z.array(AnswerSchema).max(1000),
        note: z.string().max(5000),
        expectedRevision: z.number().int().nonnegative(),
    })
    .strict();
export const SubmitInputSchema = DraftInputSchema.extend({
    idempotencyKey: z.string().min(8).max(100),
});
export const SampleReplacementSchema = z
    .object({ id: z.string(), expectedRevision: z.number().int().positive() })
    .strict();
export type SampleReplacement = z.infer<typeof SampleReplacementSchema>;
export const DimensionSchema = z
    .object({
        id: z.string(),
        label: z.string(),
        percentage: z.number().min(0).max(100).nullable(),
        letter: z.string().nullable(),
        answered: z.number().int(),
        total: z.number().int(),
        rawScore: z.number().int().nullable().optional(),
        tScore: z.number().nullable().optional(),
        standardError: z.number().nullable().optional(),
        normBand: z.string().nullable().optional(),
        nearCut: z.boolean().optional(),
        orientation: z.enum(['high', 'low']).optional(),
        hideScore: z.boolean().optional(),
    })
    .strict();
export const BodySchema = z
    .object({
        variant: BuildVariantSchema,
        source: z.enum(['bmi-for-age', 'default']),
        reason: z.string().nullable(),
        bmi: z.number().nullable(),
        ageAtMeasurementDays: z.number().nullable(),
        ageAtMeasurementMonths: z.number().nullable(),
        ageAtMeasurementYears: z.number().nullable(),
        ageMethod: z.literal('date-of-birth'),
        referenceId: z.string(),
    })
    .strict();
export const ContextDimensionSchema = DimensionSchema.extend({
    meaning: z.string().nullable(),
    pair: z.array(z.object({ letter: z.string(), label: z.string() }).strict()),
}).strict();
export const ResultSchema = z
    .object({
        status: z.enum(['complete', 'partial']),
        code: z.string().nullable(),
        /**
         * One character per dimension: its letter, or `?` when the answers
         * left it undecided. Results saved before this field existed leave it
         * out, so read it through `shapeCodeOf`.
         */
        shapeCode: z
            .string()
            .regex(/^[A-Za-z?]+$/)
            .optional(),
        name: z.string(),
        description: z.string(),
        dimensions: z.array(DimensionSchema),
        categories: z.array(DimensionSchema),
        contextDimensions: z.array(ContextDimensionSchema).default([]),
        contextCode: z.string().nullable().default(null),
        weeklyCode: z.string().nullable().default(null),
        body: BodySchema,
        /** Legacy sprite reference kept so older saved weeks still parse. */
        artwork: ArtworkSchema.optional(),
        rig: RigSchema.optional(),
        releaseId: z.string(),
        versions: z.record(z.string(), z.string()),
        methods: z.record(z.string(), z.string()).optional(),
        profileRevision: z.number().int(),
        disclosure: z.string(),
    })
    .strict();
/** One item per slot, by catalogue id. A missing slot is left bare. */
export const OutfitSchema = z
    .object({
        head: z.string().max(40).optional(),
        face: z.string().max(40).optional(),
        neck: z.string().max(40).optional(),
        hand: z.string().max(40).optional(),
    })
    .strict();
export const ReflectionSchema = z
    .object({
        id: z.string(),
        entryDate: z.string(),
        createdAt: z.string(),
        updatedAt: z.string(),
        revision: z.number().int(),
        sample: z.boolean(),
        sampleEdited: z.boolean().default(false),
        result: ResultSchema,
        /** Outfit of the Day: the default outfit when the entry was saved. */
        outfit: OutfitSchema.nullable().optional(),
    })
    .strict();
export const AnswerRowSchema = z
    .object({
        questionId: z.string(),
        question: z.string(),
        category: z.string(),
        categoryId: z.string().optional(),
        choiceId: z.string(),
        choice: z.string(),
        notSure: z.boolean(),
    })
    .strict();
export const SessionSchema = z
    .object({
        id: z.string(),
        releaseId: z.string(),
        questionnaireVersion: z.string(),
        entryDate: z.string(),
        revision: z.number().int(),
        retakeId: z.string().nullable(),
        categories: z.array(CategorySchema),
        questions: z.array(QuestionSchema),
        answers: z.array(AnswerSchema),
        note: z.string(),
    })
    .strict();
export const FormSchema = z
    .object({
        code: z.string(),
        name: z.string(),
        description: z.string(),
        traits: z.array(
            z.object({ label: z.string(), value: z.string() }).strict(),
        ),
        /** Legacy sprite reference kept so older saved weeks still parse. */
        artwork: ArtworkSchema.optional(),
        rig: RigSchema.optional(),
    })
    .strict();
export const AccountCapabilitiesSchema = z
    .object({
        authProviders: z.array(z.enum(['google', 'demo'])),
        sampleSeeding: z.boolean(),
        demoImpersonation: z.boolean(),
    })
    .strict();
export const AccountSchema = z
    .object({
        signedIn: z.boolean(),
        demo: z.boolean(),
        mode: z.enum(['demo', 'live']).default('demo'),
        capabilities: AccountCapabilitiesSchema.default({
            authProviders: ['demo'],
            sampleSeeding: true,
            demoImpersonation: true,
        }),
        displayName: z.string(),
        profileRevision: z.number().int(),
        preferences: PreferencesSchema,
        setupStatus: z
            .enum(['not-started', 'completed', 'skipped'])
            .default('not-started'),
        needsProfileSetup: z.boolean().default(false),
    })
    .strict();
export const AiTargetSchema = z.discriminatedUnion('kind', [
    z
        .object({
            kind: z.literal('reflection'),
            id: z.string().min(1),
        })
        .strict(),
    z
        .object({
            kind: z.literal('preview'),
            checkinId: z.string().min(1),
            previewId: z.string().min(1),
        })
        .strict(),
]);
export const ProfileResponseSchema = z
    .object({
        profile: ProfileSchema,
        revision: z.number().int(),
        ageYears: z.number().int().nullable(),
        measurementGuidance: z.string(),
    })
    .strict();
export const PreviewSchema = z
    .object({
        previewId: z.string(),
        reflection: ReflectionSchema,
    })
    .strict();
export const AnswersResponseSchema = z
    .object({
        answers: z.array(AnswerRowSchema),
        note: z.string(),
        releaseId: z.string(),
    })
    .strict();
export const HistoryPageSchema = z
    .object({
        items: z.array(ReflectionSchema),
        nextCursor: z.string().nullable(),
    })
    .strict();
export const ReferenceEntrySchema = z
    .object({
        id: z.string().min(1),
        domain: z.string().min(1),
        title: z.string().min(1),
        shortTitle: z.string().min(1).optional(),
        version: z.string().min(1).optional(),
        ageRange: z.string().min(1).optional(),
        recallWindow: z.string().min(1).optional(),
        copyright: z.string().min(1),
        tableSource: z.string().min(1).optional(),
        notes: z.string().min(1).optional(),
        url: z.string().url().optional(),
    })
    .strict();
export const ReferencesGroupSchema = z
    .object({
        releaseId: z.string().min(1),
        label: z.string().min(1),
        ageRange: z.string().nullable(),
        placeholder: z.boolean().default(false),
        notice: z.string().nullable().default(null),
        disclosure: z.string(),
        scoringNotes: z.array(z.string()).default([]),
        entries: z.array(ReferenceEntrySchema).default([]),
    })
    .strict();
export const ReferencesResponseSchema = z
    .object({
        mode: z.enum(['single', 'pair']),
        groups: z.array(ReferencesGroupSchema),
        bodyReference: z
            .object({
                id: z.string(),
                source: z.string().url(),
                version: z.string(),
                supportedAgeYears: z.tuple([
                    z.number().int(),
                    z.number().int(),
                ]),
            })
            .strict(),
    })
    .strict();
export const AppErrorSchema = z
    .object({
        error: z
            .object({
                code: z.enum([
                    'VALIDATION',
                    'UNAUTHENTICATED',
                    'FORBIDDEN',
                    'NOT_FOUND',
                    'CONFLICT',
                    'OFFLINE',
                    'TIMEOUT',
                    'RATE_LIMITED',
                    'UNAVAILABLE',
                    'ABORTED',
                    'UNEXPECTED',
                ]),
                message: z.string(),
                retryable: z.boolean(),
                fieldErrors: z.record(z.string(), z.string()).optional(),
                existingEntry: ReflectionSchema.pick({
                    id: true,
                    entryDate: true,
                })
                    .extend({
                        revision: z.number().int().optional(),
                    })
                    .optional(),
                midnightRollover: z
                    .object({
                        targetDate: z.string(),
                        existingEntry: z
                            .object({
                                id: z.string(),
                                entryDate: z.string(),
                                revision: z.number().int(),
                            })
                            .strict()
                            .optional(),
                    })
                    .strict()
                    .optional(),
                editLocked: z.boolean().optional(),
                requiresAgeInput: z.boolean().optional(),
            })
            .strict(),
    })
    .strict();
export const DewEntrySchema = z
    .object({
        eventKey: z.string(),
        amount: z.number().int(),
        createdAt: z.string(),
    })
    .strict();
export const WalletSchema = z
    .object({
        balance: z.number().int(),
        /** Newest first. */
        entries: z.array(DewEntrySchema),
        owned: z.array(z.string()),
        /** Null draws Classic Mimu with no cosmetics. */
        defaultOutfit: OutfitSchema.nullable(),
    })
    .strict();
export const EarnedBadgeSchema = z
    .object({
        id: z.string(),
        /** The entry day that first met the badge's rule. */
        earnedOn: z.string(),
        /** When the server stored it, which can be later for past check-ins. */
        awardedAt: z.string(),
    })
    .strict();
export const BadgesResponseSchema = z
    .object({ earned: z.array(EarnedBadgeSchema) })
    .strict();
export const RecapOpenResponseSchema = z
    .object({ wallet: WalletSchema, awarded: z.boolean() })
    .strict();
export const MetFormsResponseSchema = z
    .object({ codes: z.array(z.string()) })
    .strict();
export type Profile = z.infer<typeof ProfileSchema>;
export type Preferences = z.infer<typeof PreferencesSchema>;
export type Answer = z.infer<typeof AnswerSchema>;
export type DraftInput = z.infer<typeof DraftInputSchema>;
export type CheckinSession = z.infer<typeof SessionSchema>;
export type AssessmentResult = z.infer<typeof ResultSchema>;
export type Reflection = z.infer<typeof ReflectionSchema>;
export type AnswerRow = z.infer<typeof AnswerRowSchema>;
export type MimuForm = z.infer<typeof FormSchema>;
export type MimuRig = z.infer<typeof RigSchema>;
export type AccountCapabilities = z.infer<typeof AccountCapabilitiesSchema>;
export type Account = z.infer<typeof AccountSchema>;
export type AiTarget = z.infer<typeof AiTargetSchema>;
export type ProfileResponse = z.infer<typeof ProfileResponseSchema>;
export type Preview = z.infer<typeof PreviewSchema>;
export type AnswersResponse = z.infer<typeof AnswersResponseSchema>;
export type HistoryPage = z.infer<typeof HistoryPageSchema>;
export type ReferenceEntry = z.infer<typeof ReferenceEntrySchema>;
export type ReferencesGroup = z.infer<typeof ReferencesGroupSchema>;
export type ReferencesResponse = z.infer<typeof ReferencesResponseSchema>;
export type ApiError = z.infer<typeof AppErrorSchema>['error'];
export type Outfit = z.infer<typeof OutfitSchema>;
export type DewEntry = z.infer<typeof DewEntrySchema>;
export type Wallet = z.infer<typeof WalletSchema>;
export type EarnedBadgeRecord = z.infer<typeof EarnedBadgeSchema>;
export type BadgesResponse = z.infer<typeof BadgesResponseSchema>;
export type RecapOpenResponse = z.infer<typeof RecapOpenResponseSchema>;
export type MetFormsResponse = z.infer<typeof MetFormsResponseSchema>;
