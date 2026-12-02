import { z } from 'zod';
import {
    AnswerRowSchema,
    AnswerSchema,
    emptyProfile,
    PreferencesSchema,
    ProfileSchema,
    ReflectionSchema,
    type HistoryPage,
    type Preferences,
    type Profile,
    type Reflection,
} from '../../../shared/contracts.ts';
import { completedYears, today } from '../dates.ts';
import { ServiceError } from '../errors.ts';
import {
    CheckinSubmissionSchema,
    type ActiveCheckinFilter,
    type CheckinRecord,
    type LiveStore,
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
    week_start: string;
    week_end: string;
    created_at: string;
    updated_at: string;
    result: unknown;
    answers?: unknown;
    note?: string;
    release_version?: string;
};

type SettingsRow = {
    week_starts_on: number;
    reduced_motion: boolean;
    suggestions: boolean;
    auto_advance: boolean;
    body_proportion: string;
    theme: string;
};

type CheckinSessionRow = {
    id: string;
    user_id: string;
    week_start: string;
    week_end: string;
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
    return ReflectionSchema.parse({
        id: row.id,
        weekStart: row.week_start,
        weekEnd: row.week_end,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        revision: 1,
        sample: false,
        sampleEdited: false,
        result: row.result,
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
        weekStart: row.week_start,
        weekEnd: row.week_end,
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
        const url = `${rest.base}/rest/v1/user_settings?user_id=eq.${encodeURIComponent(userId)}&select=week_starts_on,reduced_motion,suggestions,auto_advance,body_proportion,theme&limit=1`;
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
        select: 'id,week_start,week_end,created_at,updated_at,result',
        order: 'week_start.desc,id.asc',
        limit: String(input.limit + 1),
    });
    if (input.cursor) query.set('week_start', `lt.${input.cursor}`);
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
        nextCursor: hasMore ? (items.at(-1)?.weekStart ?? null) : null,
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
            `&select=id,week_start,week_end,created_at,updated_at,result&limit=1`;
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

export async function findLiveReflectionByWeek(
    userId: string,
    accessToken: string,
    weekStart: string,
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
            `?user_id=eq.${encodeURIComponent(userId)}&week_start=eq.${encodeURIComponent(weekStart)}` +
            `&select=id,week_start,week_end,created_at,updated_at,result&limit=1`;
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
            `&select=id,week_start,week_end,release_version,answers,note,result,created_at,updated_at&limit=1`;
        const response = await fetch(url, {
            headers: userHeaders(accessToken, rest.anonKey),
            signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return null;
        const rows = (await response.json()) as CheckinRow[];
        if (!Array.isArray(rows) || !rows[0]) return null;
        const row = rows[0];
        const summary = mapCheckinRow(row);
        const parsedAnswers = AnswerRowSchema.array().safeParse(
            row.answers ?? [],
        );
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
    } catch {
        return null;
    }
}

export async function deleteLiveReflection(
    id: string,
    userId: string,
    accessToken: string,
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<boolean> {
    const rest = userRestConfig(config);
    if (!rest)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live check-in storage is not configured.',
        );
    const response = await fetch(
        `${rest.base}/rest/v1/weekly_checkins?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(userId)}`,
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
    return Array.isArray(deleted) && deleted.length > 0;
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
            `&select=id,user_id,week_start,week_end,release_id,revision,answers,note,retake_id,retake_revision,submissions,expires_at&limit=1`;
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
            week_start: `eq.${filter.weekStart}`,
            expires_at: `gt.${new Date(filter.nowMs).toISOString()}`,
            select: 'id,user_id,week_start,week_end,release_id,revision,answers,note,retake_id,retake_revision,submissions,expires_at',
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
                week_start: record.weekStart,
                week_end: record.weekEnd,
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
    config: SupabaseReadConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): Promise<void> {
    const rest = userRestConfig(config);
    if (!rest)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live storage is not configured.',
        );
    for (const table of [
        'checkin_sessions',
        'weekly_checkins',
        'profiles',
        'user_settings',
    ]) {
        const response = await fetch(
            `${rest.base}/rest/v1/${table}?user_id=eq.${encodeURIComponent(userId)}`,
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
): Promise<Reflection> {
    const supabaseUrl = config.supabaseUrl?.trim();
    const serviceRoleKey = config.supabaseServiceRoleKey?.trim();
    if (!supabaseUrl || !serviceRoleKey)
        throw new ServiceError(
            'UNAVAILABLE',
            'Live check-in storage is not configured on this server.',
        );
    const body = {
        user_id: userId,
        week_start: record.summary.weekStart,
        week_end: record.summary.weekEnd,
        release_version: record.summary.result.releaseId,
        answers: record.answers,
        note: record.note,
        result: record.summary.result,
        measurement_context: {
            variant: record.summary.result.body.variant,
            ageYears: record.summary.result.body.ageAtMeasurementYears,
            source: record.summary.result.body.source,
        },
        updated_at: new Date().toISOString(),
    };
    // Supabase's new `sb_secret_*` keys are non-JWT API keys and must be sent
    // only via `apikey` (sending `Authorization: Bearer sb_secret_*` fails JWT
    // parsing on PostgREST). Legacy JWT `service_role` keys use both headers.
    const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation',
        apikey: serviceRoleKey,
    };
    if (!serviceRoleKey.startsWith('sb_secret_')) {
        headers.Authorization = `Bearer ${serviceRoleKey}`;
    }
    const response = await fetch(
        `${supabaseUrl.replace(/\/$/, '')}/rest/v1/weekly_checkins?on_conflict=user_id,week_start`,
        {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(8000),
        },
    );
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'Your check-in could not be saved right now. Please try again.',
        );
    const rows = (await response.json()) as CheckinRow[];
    if (!Array.isArray(rows) || !rows[0])
        throw new ServiceError(
            'UNEXPECTED',
            'The saved check-in response was incomplete.',
        );
    return mapCheckinRow(rows[0]);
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
        findReflectionByWeek: (userId, accessToken, weekStart) =>
            findLiveReflectionByWeek(userId, accessToken, weekStart, config),
        readStoredReflection: (id, userId, accessToken) =>
            readLiveStoredReflection(id, userId, accessToken, config),
        deleteReflection: (id, userId, accessToken) =>
            deleteLiveReflection(id, userId, accessToken, config),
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
        saveCheckin: (userId, record) =>
            writeCanonicalCheckin(userId, record, config),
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
