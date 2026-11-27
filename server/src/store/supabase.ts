import {
    emptyProfile,
    ProfileSchema,
    type Profile,
} from '../../../shared/contracts.ts';
import { completedYears, today } from '../dates.ts';

export type SupabaseReadConfig = {
    supabaseUrl?: string;
    supabaseAnonKey?: string;
};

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
