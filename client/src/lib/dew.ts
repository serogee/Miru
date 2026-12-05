import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { Wallet } from '../../../shared/contracts';
import { createHttpServices } from '../integrations/connectors/http';

export type DewWalletLoader = (
    signal?: AbortSignal,
) => Promise<Pick<Wallet, 'balance'>>;

type DewState = {
    balance: number | null;
    version: number;
};

let state: DewState = { balance: null, version: 0 };
const listeners = new Set<() => void>();
let fallbackLoader: DewWalletLoader | null = null;

function notify() {
    listeners.forEach((listener) => listener());
}

export function getDewBalanceSnapshot(): number | null {
    return state.balance;
}

function getDewVersionSnapshot(): number {
    return state.version;
}

export function subscribeDewBalance(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function publishDewBalance(balance: number | null): void {
    if (state.balance === balance) return;
    state = { ...state, balance };
    notify();
}

export function invalidateDewBalance(): void {
    state = { ...state, version: state.version + 1 };
    notify();
}

export function resetDewBalance(): void {
    if (state.balance === null && state.version === 0) return;
    state = { balance: null, version: state.version + 1 };
    notify();
}

export function getFallbackDewLoader(): DewWalletLoader {
    if (!fallbackLoader) {
        const services = createHttpServices();
        fallbackLoader = (signal) => services.getWallet(signal);
    }
    return fallbackLoader;
}

/**
 * Reads the signed-in account's Dew balance from the shared store so header
 * pills, mobile account menu rows, and the Camp Pack stay in sync without
 * waiting for a route change.
 */
export function useDewBalance({
    signedIn,
    loadWallet,
    refreshKey,
    fetch = true,
}: {
    signedIn: boolean;
    loadWallet?: DewWalletLoader | null;
    refreshKey?: string;
    fetch?: boolean;
}): number | null {
    const balance = useSyncExternalStore(
        subscribeDewBalance,
        getDewBalanceSnapshot,
        () => null,
    );
    const version = useSyncExternalStore(
        subscribeDewBalance,
        getDewVersionSnapshot,
        () => 0,
    );
    const loaderRef = useRef(loadWallet);
    loaderRef.current = loadWallet;
    const hasLoader = Boolean(loadWallet);

    useEffect(() => {
        if (!fetch) return;
        if (!signedIn || !hasLoader) {
            publishDewBalance(null);
            return;
        }
        const loader = loaderRef.current;
        if (!loader) return;
        const controller = new AbortController();
        loader(controller.signal)
            .then((wallet) => {
                if (!controller.signal.aborted) {
                    publishDewBalance(wallet.balance);
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    publishDewBalance(null);
                }
            });
        return () => controller.abort();
    }, [fetch, signedIn, hasLoader, refreshKey, version]);

    return signedIn ? balance : null;
}
