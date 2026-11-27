import type { FastifyRequest } from 'fastify';

export type SupabaseAuthConfig = {
    supabaseUrl?: string;
    supabaseAnonKey?: string;
};

export type ResolvedCaller =
    | { kind: 'live'; userId: string; token: string }
    | { kind: 'demo'; userId: string };

export function extractBearerToken(request: FastifyRequest): string | null {
    const header = request.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    return token || null;
}

/** Verify a Supabase user JWT via /auth/v1/user using only the anon key. */
export function createSupabaseTokenVerifier(
    config: SupabaseAuthConfig = {
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
    },
): (token: string) => Promise<string | null> {
    return async (token: string): Promise<string | null> => {
        const supabaseUrl = config.supabaseUrl?.trim();
        const supabaseAnonKey = config.supabaseAnonKey?.trim();
        if (!supabaseUrl || !supabaseAnonKey) return null;
        try {
            const response = await fetch(
                `${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                        apikey: supabaseAnonKey,
                    },
                    signal: AbortSignal.timeout(8000),
                },
            );
            if (!response.ok) return null;
            const user = (await response.json()) as { id?: string };
            return typeof user.id === 'string' ? user.id : null;
        } catch {
            return null;
        }
    };
}

/**
 * Resolve an authenticated caller for endpoints that support both live
 * Supabase Bearer tokens and (in demo mode) signed-in miru-demo sessions.
 */
export async function resolveSignedInCaller(
    request: FastifyRequest,
    options: {
        mode: 'demo' | 'live';
        verifyToken: (token: string) => Promise<string | null>;
        resolveDemoUserId?: (request: FastifyRequest) => string | null;
    },
): Promise<ResolvedCaller | null> {
    const token = extractBearerToken(request);
    if (token) {
        const userId = await options.verifyToken(token);
        return userId ? { kind: 'live', userId, token } : null;
    }
    if (options.mode === 'demo' && options.resolveDemoUserId) {
        const demoUserId = options.resolveDemoUserId(request);
        if (demoUserId) return { kind: 'demo', userId: demoUserId };
    }
    return null;
}
