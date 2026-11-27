import {
    AnswerRowSchema,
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
import type { StoredReflection } from '../store.ts';

export type SupabaseReadConfig = {
    supabaseUrl?: string;
    supabaseAnonKey?: string;
};

export type SupabaseStoreConfig = SupabaseReadConfig & {
    /** Server-only privileged key, used exclusively for canonical weekly_checkins writes. */
    supabaseServiceRoleKey?: string;
};

export type LiveStore = {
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
    readStoredReflection(
        id: string,
        userId: string,
        accessToken: string,
    ): Promise<StoredReflection | null>;
    deleteReflection(
        id: string,
        userId: string,
        accessToken: string,
    ): Promise<boolean>;
    clearUserData(userId: string, accessToken: string): Promise<void>;
    saveCheckin(userId: string, record: StoredReflection): Promise<Reflection>;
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
};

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
            503,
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
            503,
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
        const url = `${rest.base}/rest/v1/user_settings?user_id=eq.${encodeURIComponent(userId)}&select=week_starts_on,reduced_motion,suggestions,auto_advance&limit=1`;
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
            503,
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
                updated_at: new Date().toISOString(),
            }),
            signal: AbortSignal.timeout(8000),
        },
    );
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'Your preferences could not be saved right now. Please try again.',
            503,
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
            503,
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
            503,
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
            503,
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
            503,
        );
    const deleted = (await response.json().catch(() => [])) as unknown[];
    return Array.isArray(deleted) && deleted.length > 0;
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
            503,
        );
    for (const table of ['weekly_checkins', 'profiles', 'user_settings']) {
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
                503,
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
            503,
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
    const response = await fetch(
        `${supabaseUrl.replace(/\/$/, '')}/rest/v1/weekly_checkins?on_conflict=user_id,week_start`,
        {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates,return=representation',
                Authorization: `Bearer ${serviceRoleKey}`,
                apikey: serviceRoleKey,
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(10000),
        },
    );
    if (!response.ok)
        throw new ServiceError(
            'UNAVAILABLE',
            'Your check-in could not be saved right now. Please try again.',
            503,
        );
    const rows = (await response.json()) as CheckinRow[];
    if (!Array.isArray(rows) || !rows[0])
        throw new ServiceError(
            'UNEXPECTED',
            'The saved check-in could not be read back.',
            500,
        );
    return mapCheckinRow(rows[0]);
}

/**
 * Dual-client Supabase store: all reads, profile/settings writes, and deletes
 * use the caller's JWT (RLS active); canonical weekly_checkins writes use the
 * server-only service-role key.
 */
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
        readStoredReflection: (id, userId, accessToken) =>
            readLiveStoredReflection(id, userId, accessToken, config),
        deleteReflection: (id, userId, accessToken) =>
            deleteLiveReflection(id, userId, accessToken, config),
        clearUserData: (userId, accessToken) =>
            clearLiveUserData(userId, accessToken, config),
        saveCheckin: (userId, record) =>
            writeCanonicalCheckin(userId, record, config),
    };
}

/**
 * Derive the minor safety flag from a stored profile's dateOfBirth.
 * Defaults safely to true whenever dateOfBirth is absent or unparseable.
 * Note: dateOfBirth is user-editable in profiles, so this is server-derived
 * rather than age-verified.
 */
export function isMinorFromProfile(
    profile: Profile | null | undefined,
    now: Date = new Date(),
): boolean {
    if (!profile?.dateOfBirth) return true;
    try {
        const years = completedYears(profile.dateOfBirth, today(now));
        return years < 18;
    } catch {
        return true;
    }
}
