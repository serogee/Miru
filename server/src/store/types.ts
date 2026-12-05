import { z } from 'zod';
import {
    AnswerRowSchema,
    AnswerSchema,
    DewEntrySchema,
    OutfitSchema,
    PreferencesSchema,
    ProfileSchema,
    ReflectionSchema,
    type DewEntry,
    type EarnedBadgeRecord,
    type HistoryPage,
    type Outfit,
    type Preferences,
    type Profile,
    type Reflection,
} from '../../../shared/contracts.ts';
import type { BadgeDay, EarnedBadge } from '../../../shared/badges.ts';
import { DEFAULT_REMINDER_TIME } from '../../../shared/reminder.ts';

export const defaultPreferences: Preferences = {
    weekStartsOn: 1,
    reducedMotion: false,
    suggestions: false,
    autoAdvance: true,
    bodyProportion: 'original',
    theme: 'mixed',
    timeZone: null,
    reminderEnabled: false,
    reminderTime: DEFAULT_REMINDER_TIME,
    shareAnonymousPulse: true,
};

export const OwnerSchema = z
    .object({
        id: z.string(),
        profileId: z.string(),
        profileRevision: z.number().int(),
        preferences: PreferencesSchema,
        setupStatus: z
            .enum(['not-started', 'completed', 'skipped'])
            .default('not-started'),
        hasSignedIn: z.boolean().default(false),
        seededSamplesVersion: z.string().nullable().default(null),
        defaultOutfit: OutfitSchema.nullable().default(null),
    })
    .strict();

export const BrowserSessionSchema = z
    .object({
        ownerId: z.string(),
        signedIn: z.boolean(),
        firstLoginSetupPending: z.boolean().default(false),
        lastAccountId: z.string().nullable(),
        timeZone: z.string().min(1).nullable().default(null),
        expiresAt: z.number(),
    })
    .strict();

export const StoredReflectionSchema = z
    .object({
        ownerId: z.string(),
        profileId: z.string(),
        summary: ReflectionSchema,
        selections: z.array(AnswerSchema),
        answers: z.array(AnswerRowSchema),
        note: z.string(),
    })
    .strict();

export const CheckinSubmissionSchema = z
    .object({
        fingerprint: z.string(),
        preview: StoredReflectionSchema,
    })
    .strict();

export const CheckinSchema = z
    .object({
        id: z.string(),
        ownerId: z.string(),
        liveUserId: z.string().nullable().default(null),
        profileId: z.string(),
        profileRevision: z.number().int(),
        releaseId: z.string(),
        entryDate: z.string(),
        revision: z.number().int(),
        answers: z.array(AnswerSchema),
        note: z.string(),
        retakeId: z.string().nullable(),
        replacesId: z.string().nullable().default(null),
        retakeRevision: z.number().nullable(),
        expiresAt: z.number(),
        submissions: z.record(z.string(), CheckinSubmissionSchema),
    })
    .strict();

export const StateSchema = z
    .object({
        schemaVersion: z.literal(2),
        owners: z.record(z.string(), OwnerSchema),
        profiles: z.record(z.string(), ProfileSchema),
        browserSessions: z.record(z.string(), BrowserSessionSchema),
        checkins: z.record(z.string(), CheckinSchema),
        reflections: z.record(z.string(), StoredReflectionSchema),
        examples: z.record(z.string(), StoredReflectionSchema),
        revisions: z.record(z.string(), z.array(StoredReflectionSchema)),
        saveKeys: z.record(
            z.string(),
            z
                .object({ fingerprint: z.string(), reflectionId: z.string() })
                .strict(),
        ),
        /** Dew ledger rows by owner id, oldest first. */
        dew: z.record(z.string(), z.array(DewEntrySchema)).default({}),
        /** Unlocked item ids by owner id, each with its unlock time. */
        wardrobe: z
            .record(z.string(), z.record(z.string(), z.string()))
            .default({}),
        /** Earned badges by owner id, then badge id. */
        badges: z
            .record(
                z.string(),
                z.record(
                    z.string(),
                    z
                        .object({ earnedOn: z.string(), awardedAt: z.string() })
                        .strict(),
                ),
            )
            .default({}),
    })
    .strict();

export type State = z.infer<typeof StateSchema>;
export type StoredReflection = z.infer<typeof StoredReflectionSchema>;
export type CheckinRecord = z.infer<typeof CheckinSchema>;

export const newState = (): State => ({
    schemaVersion: 2,
    owners: {},
    profiles: {},
    browserSessions: {},
    checkins: {},
    reflections: {},
    examples: {},
    revisions: {},
    saveKeys: {},
    dew: {},
    wardrobe: {},
    badges: {},
});

export interface DemoRepository {
    snapshot(): State;
    update<T>(operation: (state: State) => T | Promise<T>): Promise<T>;
}

export type ActiveCheckinFilter = {
    entryDate: string;
    retakeId: string | null;
    retakeRevision: number | null;
    nowMs: number;
};

export type SaveCheckinOptions = {
    /** Target row id when updating an existing canonical entry. */
    targetId?: string;
    /** When set, updates an existing row only if its current revision matches. */
    expectedRevision?: number;
};

/**
 * Per-user Supabase store for live mode.
 * All user reads, profile/settings edits, check-in draft sessions, and deletes
 * run with the caller's own Bearer JWT so Postgres RLS enforces isolation.
 * Only `saveCheckin` uses the server-only service-role key to write canonical
 * weekly_checkins rows.
 */
export interface LiveStore {
    readProfile(userId: string, accessToken: string): Promise<Profile | null>;
    writeProfile(
        userId: string,
        accessToken: string,
        profile: Profile,
    ): Promise<Profile>;
    readSettings(
        userId: string,
        accessToken: string,
    ): Promise<Preferences | null>;
    writeSettings(
        userId: string,
        accessToken: string,
        preferences: Preferences,
    ): Promise<Preferences>;
    listReflections(
        userId: string,
        accessToken: string,
        input: { cursor?: string; limit: number },
    ): Promise<HistoryPage>;
    readReflection(
        id: string,
        userId: string,
        accessToken: string,
    ): Promise<Reflection | null>;
    findReflectionByDate?(
        userId: string,
        accessToken: string,
        entryDate: string,
    ): Promise<Reflection | null>;
    readStoredReflection(
        id: string,
        userId: string,
        accessToken: string,
    ): Promise<StoredReflection | null>;
    listAllStoredReflections?(
        userId: string,
        accessToken: string,
    ): Promise<StoredReflection[]>;
    deleteReflection(
        id: string,
        userId: string,
        accessToken: string,
        expectedRevision?: number,
    ): Promise<boolean>;
    clearUserData(userId: string, accessToken: string): Promise<void>;
    readCheckin(
        id: string,
        userId: string,
        accessToken: string,
    ): Promise<CheckinRecord | null>;
    findActiveCheckin(
        userId: string,
        accessToken: string,
        filter: ActiveCheckinFilter,
    ): Promise<CheckinRecord | null>;
    saveCheckinSession(
        userId: string,
        accessToken: string,
        record: CheckinRecord,
    ): Promise<CheckinRecord>;
    pruneExpiredCheckins?(
        userId: string,
        accessToken: string,
        nowIso: string,
    ): Promise<void>;
    saveCheckin(
        userId: string,
        record: StoredReflection,
        options?: SaveCheckinOptions,
    ): Promise<Reflection>;
    /** Reads the caller's Dew ledger, unlocked items and default outfit. */
    readWallet?(userId: string, accessToken: string): Promise<LiveWallet>;
    /**
     * Adds Dew awards and items with the service-role key. Awards whose event
     * key already exists are skipped.
     */
    grantDew?(
        userId: string,
        awards: { eventKey: string; amount: number }[],
        items?: string[],
    ): Promise<void>;
    /** Grants starter Dew and starter items atomically and idempotently. */
    grantStarter?(
        userId: string,
        amount: number,
        items: string[],
    ): Promise<void>;
    /** Spends Dew on an item in one transaction. Owned items cost nothing. */
    unlockItem?(userId: string, itemId: string, price: number): Promise<void>;
    writeDefaultOutfit?(
        userId: string,
        accessToken: string,
        outfit: Outfit | null,
    ): Promise<void>;
    /** Updates today's saved reflection outfit via server key without bumping revision. */
    writeTodayOutfit?(
        userId: string,
        entryDate: string,
        outfit: Outfit | null,
    ): Promise<Reflection | null>;
    /** Lists every distinct resolved 4-letter form code saved by the caller. */
    listMetFormCodes?(userId: string, accessToken: string): Promise<string[]>;
    /** Reads the caller's earned badges. */
    readBadges?(
        userId: string,
        accessToken: string,
    ): Promise<EarnedBadgeRecord[]>;
    /** Lists every saved check-in day, as the badge rules see it. */
    listBadgeDays?(userId: string, accessToken: string): Promise<BadgeDay[]>;
    /** Stores badges with the service-role key, skipping ones already held. */
    grantBadges?(userId: string, badges: EarnedBadge[]): Promise<void>;
    /**
     * Reads minimal non-PII rows across non-opted-out users via the server-only
     * service-role key for k-anonymized Clearing Pulse aggregation.
     */
    readPulseSourceRows?(sinceDate: string | null): Promise<PulseSourceRow[]>;
}

export type PulseSourceRow = {
    userId: string;
    entryDate: string;
    releaseVersion: string;
    code: string | null;
    contextCode: string | null;
    dimensions: Array<{
        id: string;
        letter: string | null;
        tScore?: number | null;
        orientation?: 'high' | 'low';
    }>;
};

export type LiveWallet = {
    entries: DewEntry[];
    owned: string[];
    defaultOutfit: Outfit | null;
};
