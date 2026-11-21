import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    computeWeekEnd,
    mapCheckinToReflection,
} from '../../../src/lib/history';
import {
    createSupabaseMock,
    mockSupabase,
    type SupabaseMock,
} from '../helpers/supabase';

const result = { name: 'Test Mimu', releaseId: 'miru-weekly-demo-6' };
const row = {
    id: 'week-1',
    week_start: '2026-11-16',
    created_at: '2026-11-20T00:00:00Z',
    updated_at: '2026-11-21T00:00:00Z',
    result,
};

describe('history mapping', () => {
    it('maps rows to reflections with the original version context', () => {
        const reflection = mapCheckinToReflection(row);
        expect(reflection.id).toBe('week-1');
        expect(reflection.weekStart).toBe('2026-11-16');
        expect(reflection.weekEnd).toBe('2026-11-22');
        expect(reflection.result).toEqual(result);
        expect(reflection.sample).toBe(false);
    });

    it('computes the week end including month boundaries', () => {
        expect(computeWeekEnd('2026-11-30')).toBe('2026-12-06');
    });
});

describe('per-user data isolation', () => {
    let mock: SupabaseMock;
    beforeEach(() => {
        vi.resetModules();
        mock = createSupabaseMock();
        mockSupabase(mock);
        vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
        vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
    });

    it('scopes settings reads to the signed-in user id', async () => {
        const mod = await import('../../../src/lib/data');
        await mod.getSettings('user-a');
        expect(mock.calls).toContainEqual(
            expect.objectContaining({
                table: 'user_settings',
                method: 'select',
                filters: [['user_id', 'user-a']],
            }),
        );
    });

    it('scopes settings writes to the signed-in user id', async () => {
        const mod = await import('../../../src/lib/data');
        await mod.setSettings('user-b', mod.defaultPreferences);
        expect(mock.calls).toContainEqual(
            expect.objectContaining({
                table: 'user_settings',
                method: 'upsert',
            }),
        );
        const payload = mock.upsert.mock.calls[0]![0] as { user_id: string };
        expect(payload.user_id).toBe('user-b');
    });

    it('scopes profile reads and writes to the signed-in user id', async () => {
        const mod = await import('../../../src/lib/data');
        await mod.getProfile('user-c');
        await mod.setProfile('user-c', mod.defaultProfile);
        expect(mock.calls).toContainEqual(
            expect.objectContaining({
                table: 'profiles',
                method: 'select',
                filters: [['user_id', 'user-c']],
            }),
        );
        expect(
            (mock.upsert.mock.calls[0]![0] as { user_id: string }).user_id,
        ).toBe('user-c');
    });
});

describe('save upsert', () => {
    let mock: SupabaseMock;
    beforeEach(() => {
        vi.resetModules();
        mock = createSupabaseMock();
        mockSupabase(mock);
        vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
        vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
    });

    it('upserts with the right fields on (user_id, week_start)', async () => {
        const mod = await import('../../../src/lib/history');
        await mod.upsertCheckin('user-a', {
            week_start: '2026-11-16',
            week_end: '2026-11-22',
            release_version: 'miru-weekly-demo-6',
            answers: [{ questionId: 'q1', choiceId: 'c1' }],
            note: 'A week',
            result,
            measurement_context: { variant: 'medium' },
        });
        expect(mock.upsert).toHaveBeenCalledTimes(1);
        const payload = mock.upsert.mock.calls[0]![0] as Record<
            string,
            unknown
        >;
        expect(payload.user_id).toBe('user-a');
        expect(payload.week_start).toBe('2026-11-16');
        expect(payload.release_version).toBe('miru-weekly-demo-6');
        expect(payload.answers).toEqual([{ questionId: 'q1', choiceId: 'c1' }]);
        expect(payload.result).toEqual(result);
        expect(mock.upsert.mock.calls[0]![1]).toEqual({
            onConflict: 'user_id, week_start',
        });
    });

    it('updates the same week twice rather than duplicating', async () => {
        const mod = await import('../../../src/lib/history');
        const base = {
            week_start: '2026-11-16',
            week_end: '2026-11-22',
            release_version: 'miru-weekly-demo-6',
            answers: [],
            note: '',
            result,
            measurement_context: {},
        };
        await mod.upsertCheckin('user-a', base);
        await mod.upsertCheckin('user-a', { ...base, note: 'Updated' });
        expect(mock.upsert).toHaveBeenCalledTimes(2);
        expect(mock.upsert.mock.calls[1]![1]).toEqual({
            onConflict: 'user_id, week_start',
        });
    });
});
