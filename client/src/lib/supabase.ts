import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cached: SupabaseClient | null = null;

function readConfig() {
    return {
        url: import.meta.env.VITE_SUPABASE_URL?.trim() || '',
        anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '',
    };
}

export function isSupabaseConfigured(): boolean {
    const { url, anonKey } = readConfig();
    return Boolean(url && anonKey);
}

/** Lazily create the browser Supabase client only when live auth is configured. */
export function getSupabase(): SupabaseClient {
    if (cached) return cached;
    const { url, anonKey } = readConfig();
    if (!url || !anonKey) {
        throw new Error(
            'Missing Supabase configuration. Set VITE_SUPABASE_URL and ' +
                'VITE_SUPABASE_ANON_KEY in client/.env (copy client/.env.example), ' +
                'then restart the dev server.',
        );
    }
    cached = createClient(url, anonKey);
    return cached;
}

/** Lazy proxy kept during migration so demo mode never initializes Supabase on import. */
export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
    get(_target, property, receiver) {
        const client = getSupabase();
        const value = Reflect.get(client, property, receiver);
        return typeof value === 'function' ? value.bind(client) : value;
    },
});
