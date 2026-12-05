import { z } from 'zod';
import {
    AnswerRowSchema,
    AnswerSchema,
    DewEntrySchema,
    emptyProfile,
    OutfitSchema,
    PreferencesSchema,
    ProfileSchema,
    ReflectionSchema,
    type EarnedBadgeRecord,
    type HistoryPage,
    type Outfit,
    type Preferences,
    type Profile,
    type Reflection,
} from '../../../shared/contracts.ts';
import type { BadgeDay, EarnedBadge } from '../../../shared/badges.ts';
import { completedYears, today } from '../dates.ts';
import { ServiceError } from '../errors.ts';
import {
    CheckinSubmissionSchema,
    type ActiveCheckinFilter,
    type CheckinRecord,
    type LiveStore,
    type LiveWallet,
    type PulseSourceRow,
    type SaveCheckinOptions,
    type StoredReflection,
} from './types.ts';

export type { LiveStore } from './types.ts';

export type SupabaseReadConfig = {
    supabaseUrl?: string;
    supabaseAnonKey?: string;
};

export type SupabaseStoreConfig = SupabaseReadConfig & {
    /** Server-only privileged key, used exclusively for canonical weekly_checkins writes. */
    supabaseServiceRoleKey?: string;
};

type CheckinRow = {
    id: string;
    entry_date: string;
    revision?: number;
    created_at: string;
    updated_at: string;
    result: unknown;
    answers?: unknown;
    note?: string;
    release_version?: string;
    outfit?: unknown;
};

type SettingsRow = {
    week_starts_on: number;
    reduced_motion: boolean;
    suggestions: boolean;
    auto_advance: boolean;
    body_proportion: string;
    theme: string;
    time_zone?: string | null;
    reminder_enabled?: boolean | null;
    reminder_time?: string | null;
    share_anonymous_pulse?: boolean | null;
};

type CheckinSessionRow = {
    id: string;
    user_id: string;
    entry_date: string;
    release_id: string;
    revision: number;
    answers: unknown;
    note: string;
    retake_id: string | null;
    retake_revision: number | null;
    submissions: unknown;
    expires_at: string;
};

const SubmissionsMapSchema = z.record(z.string(), CheckinSubmissionSchema);

function mapCheckinRow(row: CheckinRow): Reflection {
    const revision =
        typeof row.revision === 'number' &&
        Number.isInteger(row.revision) &&
        row.revision >= 1
            ? row.revision
            : 1;
    return ReflectionSchema.parse({
        id: row.id,
        entryDate: row.entry_date,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        revision,
        sample: false,
        sampleEdited: false,
        result: row.result,
        outfit:
            OutfitSchema.nullable().safeParse(row.outfit ?? null).data ?? null,
    });
}

function mapSessionRow(row: CheckinSessionRow): CheckinRecord {
    const parsedAnswers = AnswerSchema.array().safeParse(row.answers ?? []);
    const parsedSubmissions = SubmissionsMapSchema.safeParse(
        row.submissions ?? {},
    );
    return {
        id: row.id,
        ownerId: row.user_id,
        liveUserId: row.user_id,
        profileId: '',
        profileRevision: 0,
        releaseId: row.release_id,
        entryDate: row.entry_date,
        revision: row.revision,
        answers: parsedAnswers.success ? parsedAnswers.data : [],
        note: typeof row.note === 'string' ? row.note : '',
        retakeId: row.retake_id ?? null,
        replacesId: null,
        retakeRevision: row.retake_revision ?? null,
        expiresAt: new Date(row.expires_at).getTime(),
        submissions: parsedSubmissions.success ? parsedSubmissions.data : {},
    };
}

function userRestConfig(config: SupabaseReadConfig) {
    const supabaseUrl = config.supabaseUrl?.trim();
    const supabaseAnonKey = config.supabaseAnonKey?.trim();
    if (!supabaseUrl || !supabaseAnonKey) return null;
    return { base: supabaseUrl.replace(/\/$/, ''), anonKey: supabaseAnonKey };
}

function userHeaders(
    accessToken: string,
    anonKey: string,
    extra?: Record<string, string>,
) {
    return {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: anonKey,
        ...extra,
    };
}

/**
 * Read a live user's profile via PostgREST using the caller's own Bearer JWT
 * so Postgres RLS continues to enforce per-user isolation on reads.
 */
export async function readLiveProfile(
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<Profile | null> {
    const rest = userRestConfig(config);
    if (!rest) return null;
    try {
        const url = `${rest.base}/rest/v1/profiles?user_id=eq.${encodeURIComponent(userId)}&select=data&limit=1`;
        const response = await fetch(url, {
            headers: userHeaders(accessToken, rest.anonKey),
            signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return null;
        const rows = (await response.json()) as Array<{ data?: unknown }>;
        if (!Array.isArray(rows) || !rows[0]?.data) return null;
        const parsed = ProfileSchema.safeParse({
            ...emptyProfile,
            ...(rows[0].data as Record<string, unknown>),
        });
        return parsed.success ? parsed.data : null;
    } catch {
        return null;
    }
}

export async function writeLiveProfile(
    userId: string,
    accessToken: string,
    profile: Profile,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<Profile> {
    const rest = userRestConfig(config);
    if (!rest)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live profile storage is not configured.',
        );
    const response = await fetch(
        `${rest.base}/rest/v1/profiles?on_conflict=user_id`,
        {
            method: 'POST',
            headers: userHeaders(accessToken, rest.anonKey, {
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates',
            }),
            body: JSON.stringify({
                user_id: userId,
                data: profile,
                updated_at: new Date().toISOString(),
            }),
            signal: AbortSignal.timeout(8000),
        },
    );
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'Your profile could not be saved right now. Please try again.',
        );
    return profile;
}

export async function readLiveSettings(
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<Preferences | null> {
    const rest = userRestConfig(config);
    if (!rest) return null;
    try {
        const url = `${rest.base}/rest/v1/user_settings?user_id=eq.${encodeURIComponent(userId)}&select=week_starts_on,reduced_motion,suggestions,auto_advance,body_proportion,theme,time_zone,reminder_enabled,reminder_time,share_anonymous_pulse&limit=1`;
        const response = await fetch(url, {
            headers: userHeaders(accessToken, rest.anonKey),
            signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return null;
        const rows = (await response.json()) as SettingsRow[];
        if (!Array.isArray(rows) || !rows[0]) return null;
        const row = rows[0];
        const parsed = PreferencesSchema.safeParse({
            weekStartsOn: row.week_starts_on,
            reducedMotion: row.reduced_motion,
            suggestions: row.suggestions,
            autoAdvance: row.auto_advance,
            bodyProportion: row.body_proportion,
            theme: row.theme,
            timeZone: row.time_zone ?? null,
            reminderEnabled: row.reminder_enabled ?? false,
            // Postgres returns time values as HH:MM:SS.
            ...(row.reminder_time
                ? { reminderTime: row.reminder_time.slice(0, 5) }
                : {}),
            shareAnonymousPulse: row.share_anonymous_pulse ?? true,
        });
        return parsed.success ? parsed.data : null;
    } catch {
        return null;
    }
}

export async function writeLiveSettings(
    userId: string,
    accessToken: string,
    preferences: Preferences,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<Preferences> {
    const rest = userRestConfig(config);
    if (!rest)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live preferences storage is not configured.',
        );
    const response = await fetch(
        `${rest.base}/rest/v1/user_settings?on_conflict=user_id`,
        {
            method: 'POST',
            headers: userHeaders(accessToken, rest.anonKey, {
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates',
            }),
            body: JSON.stringify({
                user_id: userId,
                week_starts_on: preferences.weekStartsOn,
                reduced_motion: preferences.reducedMotion,
                suggestions: preferences.suggestions,
                auto_advance: preferences.autoAdvance,
                body_proportion: preferences.bodyProportion,
                theme: preferences.theme,
                time_zone: preferences.timeZone,
                reminder_enabled: preferences.reminderEnabled,
                reminder_time: preferences.reminderTime,
                share_anonymous_pulse: preferences.shareAnonymousPulse,
                updated_at: new Date().toISOString(),
            }),
            signal: AbortSignal.timeout(8000),
        },
    );
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'Your preferences could not be saved right now. Please try again.',
        );
    return preferences;
}

export async function listLiveReflections(
    userId: string,
    accessToken: string,
    input: { cursor?: string; limit: number },
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<HistoryPage> {
    const rest = userRestConfig(config);
    if (!rest)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live history storage is not configured.',
        );
    const query = new URLSearchParams({
        user_id: `eq.${userId}`,
        select: 'id,entry_date,revision,created_at,updated_at,result,outfit',
        order: 'entry_date.desc,id.asc',
        limit: String(input.limit + 1),
    });
    if (input.cursor) query.set('entry_date', `lt.${input.cursor}`);
    const response = await fetch(
        `${rest.base}/rest/v1/weekly_checkins?${query}`,
        {
            headers: userHeaders(accessToken, rest.anonKey),
            signal: AbortSignal.timeout(8000),
        },
    );
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'Your saved check-ins could not be loaded right now.',
        );
    const rows = (await response.json()) as CheckinRow[];
    const hasMore = rows.length > input.limit;
    const items = rows.slice(0, input.limit).map(mapCheckinRow);
    return {
        items,
        nextCursor: hasMore ? (items.at(-1)?.entryDate ?? null) : null,
    };
}

/**
 * Read a single owned weekly_checkins row using the caller's own Bearer JWT
 * so Postgres RLS enforces per-user isolation on reads.
 */
export async function readLiveReflection(
    id: string,
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<Reflection | null> {
    const rest = userRestConfig(config);
    if (!rest) return null;
    try {
        const url =
            `${rest.base}/rest/v1/weekly_checkins` +
            `?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(userId)}` +
            `&select=id,entry_date,revision,created_at,updated_at,result,outfit&limit=1`;
        const response = await fetch(url, {
            headers: userHeaders(accessToken, rest.anonKey),
            signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return null;
        const rows = (await response.json()) as CheckinRow[];
        if (!Array.isArray(rows) || !rows[0]) return null;
        return mapCheckinRow(rows[0]);
    } catch {
        return null;
    }
}

export async function findLiveReflectionByDate(
    userId: string,
    accessToken: string,
    entryDate: string,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<Reflection | null> {
    const rest = userRestConfig(config);
    if (!rest) return null;
    try {
        const url =
            `${rest.base}/rest/v1/weekly_checkins` +
            `?user_id=eq.${encodeURIComponent(userId)}&entry_date=eq.${encodeURIComponent(entryDate)}` +
            `&select=id,entry_date,revision,created_at,updated_at,result,outfit&limit=1`;
        const response = await fetch(url, {
            headers: userHeaders(accessToken, rest.anonKey),
            signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return null;
        const rows = (await response.json()) as CheckinRow[];
        if (!Array.isArray(rows) || !rows[0]) return null;
        return mapCheckinRow(rows[0]);
    } catch {
        return null;
    }
}

function mapStoredCheckinRow(
    userId: string,
    row: CheckinRow,
): StoredReflection {
    const summary = mapCheckinRow(row);
    const parsedAnswers = AnswerRowSchema.array().safeParse(row.answers ?? []);
    const answers = parsedAnswers.success ? parsedAnswers.data : [];
    return {
        ownerId: userId,
        profileId: '',
        summary,
        selections: answers.map((a) => ({
            questionId: a.questionId,
            choiceId: a.choiceId,
        })),
        answers,
        note: typeof row.note === 'string' ? row.note : '',
    };
}

export async function readLiveStoredReflection(
    id: string,
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<StoredReflection | null> {
    const rest = userRestConfig(config);
    if (!rest) return null;
    try {
        const url =
            `${rest.base}/rest/v1/weekly_checkins` +
            `?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(userId)}` +
            `&select=id,entry_date,revision,release_version,answers,note,result,outfit,created_at,updated_at&limit=1`;
        const response = await fetch(url, {
            headers: userHeaders(accessToken, rest.anonKey),
            signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return null;
        const rows = (await response.json()) as CheckinRow[];
        if (!Array.isArray(rows) || !rows[0]) return null;
        return mapStoredCheckinRow(userId, rows[0]);
    } catch {
        return null;
    }
}

export async function listAllLiveStoredReflections(
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<StoredReflection[]> {
    const rows = await readAllUserRows<CheckinRow>(
        `weekly_checkins?user_id=eq.${encodeURIComponent(userId)}&select=id,entry_date,revision,release_version,answers,note,result,outfit,created_at,updated_at&order=entry_date.desc,id.asc`,
        accessToken,
        config,
        'Your saved check-ins could not be loaded right now.',
    );
    return rows.map((row) => mapStoredCheckinRow(userId, row));
}

export async function deleteLiveReflection(
    id: string,
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
    expectedRevision?: number,
): Promise<boolean> {
    const rest = userRestConfig(config);
    if (!rest)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live check-in storage is not configured.',
        );
    const revFilter =
        expectedRevision !== undefined
            ? `&revision=eq.${encodeURIComponent(String(expectedRevision))}`
            : '';
    const response = await fetch(
        `${rest.base}/rest/v1/weekly_checkins?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(userId)}${revFilter}`,
        {
            method: 'DELETE',
            headers: userHeaders(accessToken, rest.anonKey, {
                Prefer: 'return=representation',
            }),
            signal: AbortSignal.timeout(8000),
        },
    );
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'That check-in could not be removed right now.',
        );
    const deleted = (await response.json().catch(() => [])) as unknown[];
    if (Array.isArray(deleted) && deleted.length > 0) return true;
    if (expectedRevision !== undefined) {
        const check = await fetch(
            `${rest.base}/rest/v1/weekly_checkins?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(userId)}&select=id&limit=1`,
            {
                headers: userHeaders(accessToken, rest.anonKey),
                signal: AbortSignal.timeout(8000),
            },
        );
        if (check.ok) {
            const existing = (await check.json().catch(() => [])) as unknown[];
            if (Array.isArray(existing) && existing.length > 0)
                throw new ServiceError(
                    'CONFLICT',
                    'This entry changed. Reload before removing it.',
                );
        }
    }
    return false;
}

export async function readLiveCheckinSession(
    id: string,
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<CheckinRecord | null> {
    const rest = userRestConfig(config);
    if (!rest) return null;
    try {
        const url =
            `${rest.base}/rest/v1/checkin_sessions` +
            `?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(userId)}` +
            `&select=id,user_id,entry_date,release_id,revision,answers,note,retake_id,retake_revision,submissions,expires_at&limit=1`;
        const response = await fetch(url, {
            headers: userHeaders(accessToken, rest.anonKey),
            signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return null;
        const rows = (await response.json()) as CheckinSessionRow[];
        if (!Array.isArray(rows) || !rows[0]) return null;
        return mapSessionRow(rows[0]);
    } catch {
        return null;
    }
}

export async function findActiveLiveCheckinSession(
    userId: string,
    accessToken: string,
    filter: ActiveCheckinFilter,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<CheckinRecord | null> {
    const rest = userRestConfig(config);
    if (!rest) return null;
    try {
        const query = new URLSearchParams({
            user_id: `eq.${userId}`,
            entry_date: `eq.${filter.entryDate}`,
            expires_at: `gt.${new Date(filter.nowMs).toISOString()}`,
            select: 'id,user_id,entry_date,release_id,revision,answers,note,retake_id,retake_revision,submissions,expires_at',
            order: 'updated_at.desc',
            limit: '10',
        });
        if (filter.retakeId === null) query.set('retake_id', 'is.null');
        else query.set('retake_id', `eq.${filter.retakeId}`);
        const response = await fetch(
            `${rest.base}/rest/v1/checkin_sessions?${query}`,
            {
                headers: userHeaders(accessToken, rest.anonKey),
                signal: AbortSignal.timeout(8000),
            },
        );
        if (!response.ok) return null;
        const rows = (await response.json()) as CheckinSessionRow[];
        for (const row of rows) {
            const mapped = mapSessionRow(row);
            if (
                mapped.retakeRevision === filter.retakeRevision &&
                Object.keys(mapped.submissions).length === 0
            )
                return mapped;
        }
        return null;
    } catch {
        return null;
    }
}

export async function writeLiveCheckinSession(
    userId: string,
    accessToken: string,
    record: CheckinRecord,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<CheckinRecord> {
    const rest = userRestConfig(config);
    if (!rest)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live check-in session storage is not configured.',
        );
    const response = await fetch(
        `${rest.base}/rest/v1/checkin_sessions?on_conflict=id`,
        {
            method: 'POST',
            headers: userHeaders(accessToken, rest.anonKey, {
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates',
            }),
            body: JSON.stringify({
                id: record.id,
                user_id: userId,
                entry_date: record.entryDate,
                release_id: record.releaseId,
                revision: record.revision,
                answers: record.answers,
                note: record.note,
                retake_id: record.retakeId,
                retake_revision: record.retakeRevision,
                submissions: record.submissions,
                expires_at: new Date(record.expiresAt).toISOString(),
                updated_at: new Date().toISOString(),
            }),
            signal: AbortSignal.timeout(8000),
        },
    );
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'Your check-in draft could not be saved right now. Please try again.',
        );
    return record;
}

export async function pruneExpiredLiveCheckinSessions(
    userId: string,
    accessToken: string,
    nowIso: string,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<void> {
    const rest = userRestConfig(config);
    if (!rest) return;
    try {
        const url =
            `${rest.base}/rest/v1/checkin_sessions` +
            `?user_id=eq.${encodeURIComponent(userId)}&expires_at=lte.${encodeURIComponent(nowIso)}`;
        await fetch(url, {
            method: 'DELETE',
            headers: userHeaders(accessToken, rest.anonKey),
            signal: AbortSignal.timeout(5000),
        });
    } catch {
        // Best-effort TTL cleanup; expired rows are already excluded on reads.
    }
}

export async function clearLiveUserData(
    userId: string,
    accessToken: string,
    config: SupabaseStoreConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
        supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
): Promise<void> {
    const rest = userRestConfig(config);
    if (!rest)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live storage is not configured.',
        );
    const service = serviceRest(config);
    const userFilter = `user_id=eq.${encodeURIComponent(userId)}`;
    const userTables = [
        'checkin_sessions',
        'weekly_checkins',
        'profiles',
        'user_settings',
    ];
    const serverOnlyTables = ['dew_ledger', 'wardrobe_items', 'user_badges'];
    for (const table of userTables) {
        const response = await fetch(
            `${rest.base}/rest/v1/${table}?${userFilter}`,
            {
                method: 'DELETE',
                headers: userHeaders(accessToken, rest.anonKey),
                signal: AbortSignal.timeout(8000),
            },
        );
        if (!response.ok)
            throw new ServiceError(
                'UNAVAILABLE',
                'Your data could not be cleared right now. Please try again.',
            );
    }
    for (const table of serverOnlyTables) {
        const response = await fetch(
            `${service.base}/rest/v1/${table}?${userFilter}`,
            {
                method: 'DELETE',
                headers: service.headers,
                signal: AbortSignal.timeout(8000),
            },
        );
        if (!response.ok)
            throw new ServiceError(
                'UNAVAILABLE',
                'Your data could not be cleared right now. Please try again.',
            );
    }
}

/**
 * Write a server-calculated canonical weekly_checkins row using the
 * server-only service-role key. This is the sole RLS-bypassing write path.
 */
export async function writeCanonicalCheckin(
    userId: string,
    record: StoredReflection,
    config: SupabaseStoreConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
    options?: SaveCheckinOptions,
): Promise<Reflection> {
    const supabaseUrl = config.supabaseUrl?.trim();
    const serviceRoleKey = config.supabaseServiceRoleKey?.trim();
    if (!supabaseUrl || !serviceRoleKey)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live check-in storage is not configured on this server.',
        );
    const base = supabaseUrl.replace(/\/$/, '');
    const isUpdate = options?.expectedRevision !== undefined;
    const sharedFields = {
        release_version: record.summary.result.releaseId,
        answers: record.answers,
        note: record.note,
        result: record.summary.result,
        outfit: record.summary.outfit ?? null,
        measurement_context: {
            variant: record.summary.result.body.variant,
            ageYears: record.summary.result.body.ageAtMeasurementYears,
            source: record.summary.result.body.source,
        },
        updated_at: new Date().toISOString(),
    };
    const body = isUpdate
        ? {
              ...sharedFields,
              revision: options.expectedRevision! + 1,
          }
        : {
              user_id: userId,
              entry_date: record.summary.entryDate,
              revision: 1,
              ...sharedFields,
          };
    // Supabase's new `sb_secret_*` keys are non-JWT API keys and must be sent
    // only via `apikey` (sending `Authorization: Bearer sb_secret_*` fails JWT
    // parsing on PostgREST). Legacy JWT `service_role` keys use both headers.
    const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
        apikey: serviceRoleKey,
    };
    if (!serviceRoleKey.startsWith('sb_secret_')) {
        headers.Authorization = `Bearer ${serviceRoleKey}`;
    }
    const targetId = options?.targetId ?? record.summary.id;
    const url = isUpdate
        ? `${base}/rest/v1/weekly_checkins` +
          `?id=eq.${encodeURIComponent(targetId)}` +
          `&user_id=eq.${encodeURIComponent(userId)}` +
          `&revision=eq.${encodeURIComponent(String(options.expectedRevision))}`
        : `${base}/rest/v1/weekly_checkins`;
    const response = await fetch(url, {
        method: isUpdate ? 'PATCH' : 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
    });
    if (response.status === 409)
        throw new ServiceError(
            'CONFLICT',
            isUpdate
                ? "Today's entry was updated elsewhere. Review it before replacing."
                : 'Today already has a saved entry.',
        );
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'Your check-in could not be saved right now. Please try again.',
        );
    const rows = (await response.json()) as CheckinRow[];
    if (!Array.isArray(rows) || !rows[0]) {
        if (isUpdate)
            throw new ServiceError(
                'CONFLICT',
                "Today's entry was updated elsewhere. Review it before replacing.",
            );
        throw new ServiceError(
            'UNEXPECTED',
            'The saved check-in response was incomplete.',
        );
    }
    return mapCheckinRow(rows[0]);
}

function serviceRest(config: SupabaseStoreConfig) {
    const supabaseUrl = config.supabaseUrl?.trim();
    const serviceRoleKey = config.supabaseServiceRoleKey?.trim();
    if (!supabaseUrl || !serviceRoleKey)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live Dew storage is not configured on this server.',
        );
    // `sb_secret_*` keys go only in `apikey`; legacy JWT keys use both headers.
    const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        apikey: serviceRoleKey,
    };
    if (!serviceRoleKey.startsWith('sb_secret_'))
        headers.Authorization = `Bearer ${serviceRoleKey}`;
    return { base: supabaseUrl.replace(/\/$/, ''), headers };
}

type DewRow = { event_key: string; amount: number; created_at: string };
type WardrobeRow = { item_id: string };

/** Reads the caller's Dew ledger, items and default outfit with their own JWT. */
export async function readLiveWallet(
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig,
): Promise<LiveWallet> {
    const rest = userRestConfig(config);
    if (!rest)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live storage is not configured.',
        );
    const user = encodeURIComponent(userId);
    const failure = 'Your Dew could not be loaded right now. Please try again.';
    const [ledger, items, settings] = await Promise.all([
        readAllUserRows<DewRow>(
            `dew_ledger?user_id=eq.${user}&select=event_key,amount,created_at&order=created_at.asc,id.asc`,
            accessToken,
            config,
            failure,
        ),
        readAllUserRows<WardrobeRow>(
            `wardrobe_items?user_id=eq.${user}&select=item_id&order=item_id.asc`,
            accessToken,
            config,
            failure,
        ),
        readUserRows<{ default_outfit: unknown }>(
            `user_settings?user_id=eq.${user}&select=default_outfit&limit=1`,
            accessToken,
            config,
            failure,
        ),
    ]);
    const outfit = OutfitSchema.nullable().safeParse(
        settings[0]?.default_outfit ?? null,
    );
    return {
        entries: ledger.map((row) =>
            DewEntrySchema.parse({
                eventKey: row.event_key,
                amount: row.amount,
                createdAt: new Date(row.created_at).toISOString(),
            }),
        ),
        owned: items.map((row) => row.item_id),
        defaultOutfit: outfit.success ? outfit.data : null,
    };
}

/** Adds awards and items with the service-role key, skipping existing keys. */
export async function grantLiveDew(
    userId: string,
    awards: { eventKey: string; amount: number }[],
    items: string[],
    config: SupabaseStoreConfig,
): Promise<void> {
    const { base, headers } = serviceRest(config);
    const post = async (path: string, rows: object[]) => {
        if (!rows.length) return;
        const response = await fetch(`${base}/rest/v1/${path}`, {
            method: 'POST',
            headers: {
                ...headers,
                Prefer: 'resolution=ignore-duplicates,return=minimal',
            },
            body: JSON.stringify(rows),
            signal: AbortSignal.timeout(8000),
        });
        if (!response.ok)
            throw new ServiceError(
                'UNAVAILABLE',
                'Your Dew could not be saved right now.',
            );
    };
    await post(
        'dew_ledger?on_conflict=user_id,event_key',
        awards.map((award) => ({
            user_id: userId,
            event_key: award.eventKey,
            amount: award.amount,
        })),
    );
    await post(
        'wardrobe_items?on_conflict=user_id,item_id',
        items.map((item) => ({ user_id: userId, item_id: item })),
    );
}

/** Grants starter Dew and starter items atomically and idempotently. */
export async function grantLiveStarter(
    userId: string,
    amount: number,
    items: string[],
    config: SupabaseStoreConfig,
): Promise<void> {
    const { base, headers } = serviceRest(config);
    const response = await fetch(`${base}/rest/v1/rpc/miru_grant_starter`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            p_user_id: userId,
            p_amount: amount,
            p_items: items,
        }),
        signal: AbortSignal.timeout(8000),
    });
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'Your starter Dew could not be saved right now.',
        );
}

/** Spends Dew on an item in one database transaction. */
export async function unlockLiveItem(
    userId: string,
    itemId: string,
    price: number,
    config: SupabaseStoreConfig,
): Promise<void> {
    const { base, headers } = serviceRest(config);
    const response = await fetch(`${base}/rest/v1/rpc/miru_unlock_item`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            p_user_id: userId,
            p_item_id: itemId,
            p_price: price,
        }),
        signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return;
    const text = await response.text().catch(() => '');
    if (text.includes('insufficient_dew'))
        throw new ServiceError(
            'CONFLICT',
            'You need a little more Dew for this item.',
        );
    throw new ServiceError(
        'UNAVAILABLE',
        'This item could not be unlocked right now. Please try again.',
    );
}

/** Saves the default outfit on the caller's own settings row. */
export async function writeLiveDefaultOutfit(
    userId: string,
    accessToken: string,
    outfit: Outfit | null,
    config: SupabaseReadConfig,
): Promise<void> {
    const rest = userRestConfig(config);
    if (!rest)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live storage is not configured.',
        );
    const response = await fetch(
        `${rest.base}/rest/v1/user_settings?on_conflict=user_id`,
        {
            method: 'POST',
            headers: userHeaders(accessToken, rest.anonKey, {
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates,return=minimal',
            }),
            body: JSON.stringify({ user_id: userId, default_outfit: outfit }),
            signal: AbortSignal.timeout(8000),
        },
    );
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'Your default outfit could not be saved right now.',
        );
}

type BadgeRow = { badge_id: string; earned_on: string; awarded_at: string };

const POSTGREST_PAGE_SIZE = 1000;

async function readUserRows<T>(
    path: string,
    accessToken: string,
    config: SupabaseReadConfig,
    failure: string,
    extraHeaders?: Record<string, string>,
): Promise<T[]> {
    const rest = userRestConfig(config);
    if (!rest)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live storage is not configured.',
        );
    const response = await fetch(`${rest.base}/rest/v1/${path}`, {
        headers: userHeaders(accessToken, rest.anonKey, extraHeaders),
        signal: AbortSignal.timeout(8000),
    });
    if (response.status === 416) return [];
    if (!response.ok) throw new ServiceError('UNAVAILABLE', failure);
    const rows = (await response.json()) as T[];
    return Array.isArray(rows) ? rows : [];
}

/** Reads every matching row across PostgREST 1,000-row Range pages. */
async function readAllUserRows<T>(
    path: string,
    accessToken: string,
    config: SupabaseReadConfig,
    failure: string,
): Promise<T[]> {
    const all: T[] = [];
    for (let offset = 0; ; offset += POSTGREST_PAGE_SIZE) {
        const page = await readUserRows<T>(path, accessToken, config, failure, {
            Range: `${offset}-${offset + POSTGREST_PAGE_SIZE - 1}`,
            'Range-Unit': 'items',
        });
        all.push(...page);
        if (page.length < POSTGREST_PAGE_SIZE) return all;
    }
}

/** Reads the caller's earned badges with their own JWT. */
export async function readLiveBadges(
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig,
): Promise<EarnedBadgeRecord[]> {
    const rows = await readAllUserRows<BadgeRow>(
        `user_badges?user_id=eq.${encodeURIComponent(userId)}&select=badge_id,earned_on,awarded_at&order=earned_on.asc,badge_id.asc`,
        accessToken,
        config,
        'Your badges could not be loaded right now. Please try again.',
    );
    return rows.map((row) => ({
        id: row.badge_id,
        earnedOn: row.earned_on,
        awardedAt: new Date(row.awarded_at).toISOString(),
    }));
}

/** Lists every saved check-in day and whether it has a note. */
export async function listLiveBadgeDays(
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig,
): Promise<BadgeDay[]> {
    const rows = await readAllUserRows<{ entry_date: string; note: string }>(
        `weekly_checkins?user_id=eq.${encodeURIComponent(userId)}&select=entry_date,note&order=entry_date.asc`,
        accessToken,
        config,
        'Your badges could not be loaded right now. Please try again.',
    );
    return rows.map((row) => ({
        entryDate: row.entry_date,
        hasNote: Boolean(row.note?.trim()),
    }));
}

/** Stores badges with the service-role key, skipping ones already held. */
export async function grantLiveBadges(
    userId: string,
    badges: EarnedBadge[],
    config: SupabaseStoreConfig,
): Promise<void> {
    if (!badges.length) return;
    const { base, headers } = serviceRest(config);
    const response = await fetch(
        `${base}/rest/v1/user_badges?on_conflict=user_id,badge_id`,
        {
            method: 'POST',
            headers: {
                ...headers,
                Prefer: 'resolution=ignore-duplicates,return=minimal',
            },
            body: JSON.stringify(
                badges.map((badge) => ({
                    user_id: userId,
                    badge_id: badge.badgeId,
                    earned_on: badge.earnedOn,
                })),
            ),
            signal: AbortSignal.timeout(8000),
        },
    );
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'Your badges could not be saved right now.',
        );
}

/** Reads every matching service-role row across PostgREST 1,000-row Range pages. */
async function readAllServiceRows<T>(
    base: string,
    headers: Record<string, string>,
    path: string,
    failure: string,
): Promise<T[]> {
    const all: T[] = [];
    for (let offset = 0; ; offset += POSTGREST_PAGE_SIZE) {
        const response = await fetch(`${base}/rest/v1/${path}`, {
            headers: {
                ...headers,
                Range: `${offset}-${offset + POSTGREST_PAGE_SIZE - 1}`,
                'Range-Unit': 'items',
            },
            signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) throw new ServiceError('UNAVAILABLE', failure);
        const page = (await response.json()) as unknown;
        if (!Array.isArray(page))
            throw new ServiceError('UNAVAILABLE', failure);
        all.push(...(page as T[]));
        if (page.length < POSTGREST_PAGE_SIZE) return all;
    }
}

/**
 * Read minimal non-PII check-in fields across non-opted-out users using the
 * server-only service-role key for k-anonymized Clearing Pulse aggregation.
 * Never selects note, answers, date_of_birth, or measurement_context.
 */
export async function readLivePulseSourceRows(
    sinceDate: string | null,
    config: SupabaseStoreConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
): Promise<PulseSourceRow[]> {
    const supabaseUrl = config.supabaseUrl?.trim();
    const serviceRoleKey = config.supabaseServiceRoleKey?.trim();
    if (!supabaseUrl || !serviceRoleKey) return [];
    const base = supabaseUrl.replace(/\/$/, '');
    const headers: Record<string, string> = {
        Accept: 'application/json',
        apikey: serviceRoleKey,
    };
    if (!serviceRoleKey.startsWith('sb_secret_')) {
        headers.Authorization = `Bearer ${serviceRoleKey}`;
    }

    const failure = 'Clearing Pulse data could not be loaded right now.';
    // Fail closed: without the full opt-out list nobody's check-ins are read.
    const optRows = await readAllServiceRows<{ user_id?: string }>(
        base,
        headers,
        'user_settings?share_anonymous_pulse=eq.false&select=user_id&order=user_id.asc',
        failure,
    );
    const optedOut = new Set<string>();
    for (const row of optRows) {
        if (typeof row.user_id === 'string') optedOut.add(row.user_id);
    }

    const query = new URLSearchParams({
        select: 'user_id,entry_date,release_version,result',
        order: 'entry_date.asc,id.asc',
    });
    if (sinceDate) query.set('entry_date', `gte.${sinceDate}`);
    const rawRows = await readAllServiceRows<{
        user_id?: string;
        entry_date?: string;
        release_version?: string;
        result?: {
            code?: string | null;
            contextCode?: string | null;
            dimensions?: Array<{
                id?: string;
                letter?: string | null;
                tScore?: number | null;
                orientation?: 'high' | 'low';
            }>;
        };
    }>(base, headers, `weekly_checkins?${query}`, failure);

    const out: PulseSourceRow[] = [];
    for (const row of rawRows) {
        if (
            typeof row.user_id !== 'string' ||
            typeof row.entry_date !== 'string' ||
            typeof row.release_version !== 'string' ||
            optedOut.has(row.user_id)
        ) {
            continue;
        }
        const dims = Array.isArray(row.result?.dimensions)
            ? row
                  .result!.dimensions.filter(
                      (d): d is NonNullable<typeof d> & { id: string } =>
                          typeof d?.id === 'string',
                  )
                  .map((d) => ({
                      id: d.id,
                      letter: typeof d.letter === 'string' ? d.letter : null,
                      tScore: typeof d.tScore === 'number' ? d.tScore : null,
                      ...(d.orientation === 'high' || d.orientation === 'low'
                          ? { orientation: d.orientation }
                          : {}),
                  }))
            : [];
        out.push({
            userId: row.user_id,
            entryDate: row.entry_date,
            releaseVersion: row.release_version,
            code: typeof row.result?.code === 'string' ? row.result.code : null,
            contextCode:
                typeof row.result?.contextCode === 'string'
                    ? row.result.contextCode
                    : null,
            dimensions: dims,
        });
    }
    return out;
}

/**
 * Updates today's saved check-in outfit with the service-role key, since
 * weekly_checkins writes are server-only in live mode. Updating an outfit is
 * purely cosmetic and leaves weekly_checkins.revision unchanged.
 */
export async function writeLiveTodayOutfit(
    userId: string,
    entryDate: string,
    outfit: Outfit | null,
    config: SupabaseStoreConfig,
): Promise<Reflection | null> {
    const { base, headers } = serviceRest(config);
    const url =
        `${base}/rest/v1/weekly_checkins` +
        `?user_id=eq.${encodeURIComponent(userId)}` +
        `&entry_date=eq.${encodeURIComponent(entryDate)}` +
        `&select=id,entry_date,revision,created_at,updated_at,result,outfit`;
    const response = await fetch(url, {
        method: 'PATCH',
        headers: {
            ...headers,
            Prefer: 'return=representation',
        },
        body: JSON.stringify({
            outfit,
            updated_at: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(8000),
    });
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            "Today's outfit could not be saved right now. Please try again.",
        );
    const rows = (await response.json()) as CheckinRow[];
    if (!Array.isArray(rows) || !rows[0]) return null;
    return mapCheckinRow(rows[0]);
}

const RESOLVED_FORM_CODE = /^[A-Z]{4}$/;

/** Lists every distinct resolved 4-letter form code across all saved check-ins. */
export async function listLiveMetFormCodes(
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig,
): Promise<string[]> {
    const rows = await readAllUserRows<{ code: string | null }>(
        `weekly_checkins?user_id=eq.${encodeURIComponent(userId)}&select=code:result->>code&order=entry_date.asc,id.asc`,
        accessToken,
        config,
        'Your Mimu forms could not be loaded right now. Please try again.',
    );
    const seen = new Set<string>();
    for (const row of rows) {
        const code = typeof row.code === 'string' ? row.code.toUpperCase() : '';
        if (RESOLVED_FORM_CODE.test(code)) seen.add(code);
    }
    return [...seen].sort();
}

export function createSupabaseLiveStore(
    config: SupabaseStoreConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
        supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
): LiveStore {
    return {
        readProfile: (userId, accessToken) =>
            readLiveProfile(userId, accessToken, config),
        writeProfile: (userId, accessToken, profile) =>
            writeLiveProfile(userId, accessToken, profile, config),
        readSettings: (userId, accessToken) =>
            readLiveSettings(userId, accessToken, config),
        writeSettings: (userId, accessToken, preferences) =>
            writeLiveSettings(userId, accessToken, preferences, config),
        listReflections: (userId, accessToken, input) =>
            listLiveReflections(userId, accessToken, input, config),
        readReflection: (id, userId, accessToken) =>
            readLiveReflection(id, userId, accessToken, config),
        findReflectionByDate: (userId, accessToken, entryDate) =>
            findLiveReflectionByDate(userId, accessToken, entryDate, config),
        readStoredReflection: (id, userId, accessToken) =>
            readLiveStoredReflection(id, userId, accessToken, config),
        listAllStoredReflections: (userId, accessToken) =>
            listAllLiveStoredReflections(userId, accessToken, config),
        deleteReflection: (id, userId, accessToken, expectedRevision) =>
            deleteLiveReflection(
                id,
                userId,
                accessToken,
                config,
                expectedRevision,
            ),
        clearUserData: (userId, accessToken) =>
            clearLiveUserData(userId, accessToken, config),
        readCheckin: (id, userId, accessToken) =>
            readLiveCheckinSession(id, userId, accessToken, config),
        findActiveCheckin: (userId, accessToken, filter) =>
            findActiveLiveCheckinSession(userId, accessToken, filter, config),
        saveCheckinSession: (userId, accessToken, record) =>
            writeLiveCheckinSession(userId, accessToken, record, config),
        pruneExpiredCheckins: (userId, accessToken, nowIso) =>
            pruneExpiredLiveCheckinSessions(
                userId,
                accessToken,
                nowIso,
                config,
            ),
        saveCheckin: (userId, record, options) =>
            writeCanonicalCheckin(userId, record, config, options),
        readWallet: (userId, accessToken) =>
            readLiveWallet(userId, accessToken, config),
        grantDew: (userId, awards, items = []) =>
            grantLiveDew(userId, awards, items, config),
        grantStarter: (userId, amount, items) =>
            grantLiveStarter(userId, amount, items, config),
        unlockItem: (userId, itemId, price) =>
            unlockLiveItem(userId, itemId, price, config),
        writeDefaultOutfit: (userId, accessToken, outfit) =>
            writeLiveDefaultOutfit(userId, accessToken, outfit, config),
        writeTodayOutfit: (userId, entryDate, outfit) =>
            writeLiveTodayOutfit(userId, entryDate, outfit, config),
        listMetFormCodes: (userId, accessToken) =>
            listLiveMetFormCodes(userId, accessToken, config),
        readBadges: (userId, accessToken) =>
            readLiveBadges(userId, accessToken, config),
        listBadgeDays: (userId, accessToken) =>
            listLiveBadgeDays(userId, accessToken, config),
        grantBadges: (userId, badges) =>
            grantLiveBadges(userId, badges, config),
        readPulseSourceRows: (sinceDate) =>
            readLivePulseSourceRows(sinceDate, config),
    };
}

/**
 * Derive minor status conservatively from a profile's dateOfBirth.
 * Missing or unparseable dates default to minorLikely = true so under-18
 * safety wording is preserved whenever age is unknown.
 */
export function isMinorFromProfile(
    profile: Profile | null | undefined,
    now = new Date(),
): boolean {
    const dob = profile?.dateOfBirth;
    if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return true;
    try {
        return completedYears(dob, today(now)) < 18;
    } catch {
        return true;
    }
}
