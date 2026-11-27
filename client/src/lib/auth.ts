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
};

const OAUTH_RETURN_KEY = 'miru-oauth-return-to';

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

function toAuthUser(
    user: { id: string; email?: string } | undefined,
): AuthUser | null {
    return user ? { id: user.id, email: user.email ?? null } : null;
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

export function useAuth() {
    const value = useContext(AuthContext);
    if (!value) throw new Error('Auth context is unavailable.');
    return value;
}
