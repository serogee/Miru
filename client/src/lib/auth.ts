import {
    createContext,
    createElement,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from 'react';
import { getSupabase, isSupabaseConfigured } from './supabase';

export type AuthUser = {
    id: string;
    email: string | null;
    avatarUrl: string | null;
    fullName: string | null;
};

const OAUTH_RETURN_KEY = 'miru-oauth-return-to';
const DEMO_HEADER_KEY = 'miru-demo-header-account';

export type DemoHeaderAccount = {
    displayName: string;
};

export function saveDemoHeaderAccount(account: DemoHeaderAccount | null): void {
    try {
        if (account)
            sessionStorage.setItem(DEMO_HEADER_KEY, JSON.stringify(account));
        else sessionStorage.removeItem(DEMO_HEADER_KEY);
    } catch {
        // sessionStorage unavailable.
    }
}

export function readDemoHeaderAccount(): DemoHeaderAccount | null {
    try {
        const raw = sessionStorage.getItem(DEMO_HEADER_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<DemoHeaderAccount>;
        return typeof parsed.displayName === 'string'
            ? { displayName: parsed.displayName }
            : null;
    } catch {
        return null;
    }
}

export function saveOAuthReturnTo(path: string | null): void {
    try {
        if (path) sessionStorage.setItem(OAUTH_RETURN_KEY, path);
        else sessionStorage.removeItem(OAUTH_RETURN_KEY);
    } catch {
        // sessionStorage unavailable; fall back to draft/default destination.
    }
}

export function consumeOAuthReturnTo(): string | null {
    try {
        const value = sessionStorage.getItem(OAUTH_RETURN_KEY);
        sessionStorage.removeItem(OAUTH_RETURN_KEY);
        return value;
    } catch {
        return null;
    }
}

export function clearOAuthReturnTo(): void {
    try {
        sessionStorage.removeItem(OAUTH_RETURN_KEY);
    } catch {
        // ignore
    }
}

type AuthContextValue = {
    user: AuthUser | null;
    loading: boolean;
    signInWithGoogle(returnTo?: string): Promise<void>;
    signOut(): Promise<void>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

function metadataString(
    metadata: Record<string, unknown> | undefined,
    keys: string[],
): string | null {
    if (!metadata) return null;
    for (const key of keys) {
        const value = metadata[key];
        if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return null;
}

function toAuthUser(
    user:
        | {
              id: string;
              email?: string;
              user_metadata?: Record<string, unknown>;
          }
        | undefined,
): AuthUser | null {
    if (!user) return null;
    return {
        id: user.id,
        email: user.email ?? null,
        avatarUrl: metadataString(user.user_metadata, [
            'avatar_url',
            'picture',
        ]),
        fullName: metadataString(user.user_metadata, ['full_name', 'name']),
    };
}

/** Read the current Supabase access token without initializing Supabase in demo mode. */
export async function getLiveAccessToken(): Promise<string | null> {
    if (!isSupabaseConfigured()) return null;
    try {
        const { data } = await getSupabase().auth.getSession();
        return data.session?.access_token ?? null;
    } catch {
        return null;
    }
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [loading, setLoading] = useState(isSupabaseConfigured());

    useEffect(() => {
        if (!isSupabaseConfigured()) {
            setUser(null);
            setLoading(false);
            return;
        }
        let mounted = true;
        const client = getSupabase();
        (async () => {
            const { data } = await client.auth.getSession();
            if (mounted) {
                setUser(toAuthUser(data.session?.user));
                setLoading(false);
            }
        })();

        const { data: authListener } = client.auth.onAuthStateChange(
            (_event, session) => {
                setUser(toAuthUser(session?.user));
                setLoading(false);
            },
        );

        return () => {
            mounted = false;
            authListener.subscription.unsubscribe();
        };
    }, []);

    async function signInWithGoogle(returnTo?: string) {
        if (returnTo) saveOAuthReturnTo(returnTo);
        const redirectTo = `${window.location.origin}/login`;
        const { error } = await getSupabase().auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo },
        });
        if (error) {
            if (returnTo) clearOAuthReturnTo();
            throw error;
        }
    }

    async function signOut() {
        if (!isSupabaseConfigured()) return;
        const { error } = await getSupabase().auth.signOut();
        if (error) throw error;
    }

    return createElement(
        AuthContext.Provider,
        { value: { user, loading, signInWithGoogle, signOut } },
        children,
    );
}

export function useOptionalAuth(): AuthContextValue | null {
    return useContext(AuthContext);
}

export function useAuth() {
    const value = useContext(AuthContext);
    if (!value) throw new Error('Auth context is unavailable.');
    return value;
}
