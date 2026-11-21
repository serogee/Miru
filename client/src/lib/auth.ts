import {
    createContext,
    createElement,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from 'react';
import { supabase } from './supabase';

export type AuthUser = {
    id: string;
    email: string | null;
};

type AuthContextValue = {
    user: AuthUser | null;
    loading: boolean;
    signInWithGoogle(): Promise<void>;
    signOut(): Promise<void>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

function toAuthUser(
    user: { id: string; email?: string } | undefined,
): AuthUser | null {
    return user ? { id: user.id, email: user.email ?? null } : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let mounted = true;
        (async () => {
            const { data } = await supabase.auth.getSession();
            if (mounted) {
                setUser(toAuthUser(data.session?.user));
                setLoading(false);
            }
        })();

        const { data: authListener } = supabase.auth.onAuthStateChange(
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

    async function signInWithGoogle() {
        const redirectTo = `${window.location.origin}/login`;
        const { error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo },
        });
        if (error) throw error;
    }

    async function signOut() {
        const { error } = await supabase.auth.signOut();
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
