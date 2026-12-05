import {
    createContext,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type DependencyList,
    type ReactNode,
} from 'react';
import type { Account } from '../../../shared/contracts';
import { createHttpServices } from '../integrations/connectors/http';
import {
    ApiFailure,
    type ApplicationServices,
} from '../integrations/contracts';
import {
    AuthProvider,
    saveDemoHeaderAccount,
    useAuth,
    useOptionalAuth,
    type AuthUser,
} from '../lib/auth';
import { clearStoredAiSuggestions } from '../lib/chat-session';
import { publishDewBalance, resetDewBalance } from '../lib/dew';
import { setStoredTheme } from '../lib/theme';

type ContextValue = {
    api: ApplicationServices;
    account: Account | null;
    accountError: Error | null;
    authUser: AuthUser | null;
    authLoading: boolean;
    accountLoading: boolean;
    signedIn: boolean;
    isDemo: boolean;
    liveSignedIn: boolean;
    signInWithGoogle: (returnTo?: string) => Promise<void>;
    signOut: () => Promise<void>;
    refreshAccount: () => Promise<void>;
    setAccount: (account: Account) => void;
};
const Context = createContext<ContextValue | null>(null);

function ServicesInner({
    children,
    services,
}: {
    children: ReactNode;
    services?: ApplicationServices;
}) {
    const auth = useAuth();
    const api = useMemo(() => services || createHttpServices(), [services]);
    const [account, setAccount] = useState<Account | null>(null);
    const [accountError, setAccountError] = useState<Error | null>(null);
    const [loadedForUserId, setLoadedForUserId] = useState<
        string | null | undefined
    >(undefined);
    const liveUserId = auth.user?.id ?? null;

    async function refreshAccount() {
        try {
            setAccount(await api.getAccount());
            setAccountError(null);
        } catch (error) {
            setAccountError(asError(error));
        } finally {
            setLoadedForUserId(liveUserId);
        }
    }

    useEffect(() => {
        if (auth.loading) return;
        const controller = new AbortController();
        api.getAccount(controller.signal)
            .then((next) => {
                setAccount(next);
                setAccountError(null);
                setLoadedForUserId(liveUserId);
            })
            .catch((error: unknown) => {
                if (!controller.signal.aborted) {
                    setAccountError(asError(error));
                    setLoadedForUserId(liveUserId);
                }
            });
        return () => controller.abort();
    }, [api, auth.loading, liveUserId]);

    const accountLoading = auth.loading || loadedForUserId !== liveUserId;
    const liveSignedIn = Boolean(liveUserId);
    const isDemo = Boolean(account?.demo && !liveSignedIn);
    const signedIn = Boolean(liveSignedIn || account?.signedIn);
    const initializedTzFor = useRef<string | null>(null);

    useEffect(() => {
        if (accountLoading || !signedIn || !account) return;
        if (account.preferences.timeZone !== null) return;
        const scopeKey = liveUserId ?? 'demo';
        if (initializedTzFor.current === scopeKey) return;
        let detected: string | null = null;
        try {
            const candidate = Intl.DateTimeFormat().resolvedOptions().timeZone;
            if (typeof candidate === 'string' && candidate.length > 0) {
                detected = candidate;
            }
        } catch {
            detected = null;
        }
        if (!detected) return;
        initializedTzFor.current = scopeKey;
        let active = true;
        api.savePreferences({ ...account.preferences, timeZone: detected })
            .then((preferences) => {
                if (active) {
                    setAccount((current) =>
                        current ? { ...current, preferences } : current,
                    );
                }
            })
            .catch(() => {
                // Non-fatal: server defaults to UTC until time zone is saved.
            });
        return () => {
            active = false;
        };
    }, [accountLoading, signedIn, account, liveUserId, api]);

    const syncedThemeKey = useRef<string | null>(null);
    useEffect(() => {
        if (accountLoading || !signedIn || !account) {
            syncedThemeKey.current = null;
            return;
        }
        const key = `${liveUserId ?? 'demo'}:${account.preferences.theme}`;
        if (syncedThemeKey.current === key) return;
        syncedThemeKey.current = key;
        setStoredTheme(account.preferences.theme);
    }, [accountLoading, signedIn, account, liveUserId]);

    useEffect(() => {
        if (isDemo && account?.signedIn) {
            saveDemoHeaderAccount({
                displayName: account.displayName || 'Demo account',
            });
        } else if (!accountLoading) {
            saveDemoHeaderAccount(null);
        }
        if (!signedIn && !accountLoading) {
            clearStoredAiSuggestions();
            publishDewBalance(null);
        }
    }, [
        isDemo,
        signedIn,
        account?.signedIn,
        account?.displayName,
        accountLoading,
    ]);

    async function signOut() {
        saveDemoHeaderAccount(null);
        clearStoredAiSuggestions();
        resetDewBalance();
        if (liveSignedIn) {
            await auth.signOut();
            await refreshAccount();
        } else {
            setAccount(await api.signOut());
        }
    }

    return (
        <Context.Provider
            value={{
                api,
                account,
                accountError,
                authUser: auth.user,
                authLoading: auth.loading,
                accountLoading,
                signedIn,
                isDemo,
                liveSignedIn,
                signInWithGoogle: auth.signInWithGoogle,
                signOut,
                refreshAccount,
                setAccount,
            }}
        >
            {account || accountError ? (
                children
            ) : (
                <main className="min-h-dvh bg-forest p-8 font-body text-cream">
                    <p role="status">Opening Miru…</p>
                </main>
            )}
        </Context.Provider>
    );
}

export function ServicesProvider({
    children,
    services,
}: {
    children: ReactNode;
    services?: ApplicationServices;
}) {
    const existingAuth = useOptionalAuth();
    if (existingAuth) {
        return <ServicesInner services={services}>{children}</ServicesInner>;
    }
    return (
        <AuthProvider>
            <ServicesInner services={services}>{children}</ServicesInner>
        </AuthProvider>
    );
}
export function useServices() {
    const value = useContext(Context);
    if (!value) throw new Error('Application services are unavailable.');
    return value;
}
/** Returns the services context when inside the app shell, or null outside it. */
export function useOptionalServices() {
    return useContext(Context);
}
/** Returns the signed-in account's preferences, or null outside the app shell. */
export function useOptionalPreferences() {
    return useContext(Context)?.account?.preferences ?? null;
}
export function asError(value: unknown): Error {
    return value instanceof Error
        ? value
        : new Error('This action could not be completed.');
}
export function useResource<T>(
    load: (signal: AbortSignal) => Promise<T>,
    dependencies: DependencyList,
) {
    const [value, setValue] = useState<T | null>(null);
    const [error, setError] = useState<Error | null>(null);
    const [loading, setLoading] = useState(true);
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        let current = true;
        setLoading(true);
        setError(null);
        setValue(null);
        load(controller.signal)
            .then((next) => {
                if (current) setValue(next);
            })
            .catch((reason: unknown) => {
                if (
                    current &&
                    !(
                        reason instanceof ApiFailure &&
                        reason.detail.code === 'ABORTED'
                    )
                )
                    setError(asError(reason));
            })
            .finally(() => {
                if (current) setLoading(false);
            });
        return () => {
            current = false;
            controller.abort();
        };
    }, [...dependencies, revision]);
    return { value, error, loading, reload: () => setRevision((n) => n + 1) };
}
