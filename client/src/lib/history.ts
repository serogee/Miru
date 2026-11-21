import type { Reflection } from '../../../shared/contracts';
import { supabase } from './supabase';

export type CheckinPayload = {
    week_start: string;
    week_end: string;
    release_version: string;
    answers: unknown;
    note: string;
    result: unknown;
    measurement_context: unknown;
};

export async function upsertCheckin(
    userId: string,
    payload: CheckinPayload,
): Promise<void> {
    const { error } = await supabase.from('weekly_checkins').upsert(
        {
            user_id: userId,
            ...payload,
            updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id, week_start' },
    );
    if (error) throw error;
}

export function computeWeekEnd(weekStart: string): string {
    const d = new Date(weekStart + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + 6);
    return d.toISOString().slice(0, 10);
}

export type CheckinRow = {
    id: string;
    week_start: string;
    created_at: string;
    updated_at: string;
    result: unknown;
};

export function mapCheckinToReflection(row: CheckinRow): Reflection {
    return {
        id: row.id,
        weekStart: row.week_start,
        weekEnd: computeWeekEnd(row.week_start),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        revision: 1,
        sample: false,
        sampleEdited: false,
        result: row.result as Reflection['result'],
    };
}
