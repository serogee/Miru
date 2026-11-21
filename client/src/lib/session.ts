import { useAuth } from './auth';
import { useServices } from '../app/Services';

export type SessionUser = {
    id: string;
    email: string | null;
};

const DEMO_USER: SessionUser = { id: 'demo-user', email: null };

/**
 * Combines Supabase auth with the legacy demo-server account. Demo mode is
 * derived from the already-loaded account state (no extra network call), so
 * there is no race with ServicesProvider's own getAccount().
 */
export function useSession() {
    const auth = useAuth();
    const { account, api, setAccount } = useServices();
    const demoMode = !auth.user && !!account?.signedIn;
    const user: SessionUser | null = auth.user
        ? auth.user
        : demoMode
          ? DEMO_USER
          : null;

    return {
        user,
        loading: auth.loading,
        demoMode,
        signedIn: !!user,
        signInWithGoogle: auth.signInWithGoogle,
        signOut: async () => {
            if (demoMode) setAccount(await api.signOut());
            else await auth.signOut();
        },
    };
}
