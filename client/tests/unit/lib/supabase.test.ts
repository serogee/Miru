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

    it('throws a clear error when env vars are missing', async () => {
        vi.stubEnv('VITE_SUPABASE_URL', '');
        vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
        await expect(import('../../../src/lib/supabase')).rejects.toThrow(
            /Missing Supabase configuration.*VITE_SUPABASE_URL.*VITE_SUPABASE_ANON_KEY/,
        );
    });

    it('creates a client with the URL and anon key when configured', async () => {
        vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
        vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
        const createClient = vi.fn(() => ({ auth: {} }));
        vi.doMock('@supabase/supabase-js', () => ({ createClient }));
        const mod = await import('../../../src/lib/supabase');
        expect(mod.supabase).toBeDefined();
        expect(createClient).toHaveBeenCalledWith(
            'https://project.supabase.co',
            'anon-key',
        );
    });
});
