import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('Supabase client configuration', () => {
    beforeEach(() => {
        vi.resetModules();
        vi.unstubAllEnvs();
    });
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.doUnmock('@supabase/supabase-js');
    });

    it('loads lazily without throwing when env vars are missing and throws only when accessed', async () => {
        vi.stubEnv('VITE_SUPABASE_URL', '');
        vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
        const mod = await import('../../../src/lib/supabase');
        expect(mod.isSupabaseConfigured()).toBe(false);
        expect(() => mod.getSupabase()).toThrow(
            /Missing Supabase configuration.*VITE_SUPABASE_URL.*VITE_SUPABASE_ANON_KEY/,
        );
    });

    it('creates a client lazily with the URL and anon key when configured', async () => {
        vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
        vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
        const createClient = vi.fn(() => ({ auth: {} }));
        vi.doMock('@supabase/supabase-js', () => ({ createClient }));
        const mod = await import('../../../src/lib/supabase');
        expect(mod.isSupabaseConfigured()).toBe(true);
        expect(createClient).not.toHaveBeenCalled();
        expect(mod.getSupabase()).toBeDefined();
        expect(createClient).toHaveBeenCalledWith(
            'https://project.supabase.co',
            'anon-key',
        );
    });
});
