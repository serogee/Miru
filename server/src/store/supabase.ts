import {
    emptyProfile,
    ProfileSchema,
    ReflectionSchema,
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
    readReflection(
        id: string,
        userId: string,
        accessToken: string,
    ): Promise<Reflection | null>;
    saveCheckin(userId: string, record: StoredReflection): Promise<Reflection>;
};

type CheckinRow = {
    id: string;
    week_start: string;
    week_end: string;
    created_at: string;
    updated_at: string;
    result: unknown;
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
    const supabaseUrl = config.supabaseUrl?.trim();
    const supabaseAnonKey = config.supabaseAnonKey?.trim();
    if (!supabaseUrl || !supabaseAnonKey) return null;
    try {
        const url =
            `${supabaseUrl.replace(/\/$/, '')}/rest/v1/profiles` +
            `?user_id=eq.${encodeURIComponent(userId)}&select=data&limit=1`;
        const response = await fetch(url, {
            headers: {
                Accept: 'application/json',
                Authorization: `Bearer ${accessToken}`,
                apikey: supabaseAnonKey,
            },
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
    const supabaseUrl = config.supabaseUrl?.trim();
    const supabaseAnonKey = config.supabaseAnonKey?.trim();
    if (!supabaseUrl || !supabaseAnonKey) return null;
    try {
        const url =
            `${supabaseUrl.replace(/\/$/, '')}/rest/v1/weekly_checkins` +
            `?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(userId)}` +
            `&select=id,week_start,week_end,created_at,updated_at,result&limit=1`;
        const response = await fetch(url, {
            headers: {
                Accept: 'application/json',
                Authorization: `Bearer ${accessToken}`,
                apikey: supabaseAnonKey,
            },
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
 * Dual-client Supabase store: reads use the caller's JWT (RLS active);
 * canonical weekly_checkins writes use the server-only service-role key.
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
        readReflection: (id, userId, accessToken) =>
            readLiveReflection(id, userId, accessToken, config),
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
