import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { Wallet } from '../../../shared/contracts';
import { createHttpServices } from '../integrations/connectors/http';

export type DewWalletLoader = (
    signal?: AbortSignal,
) => Promise<Pick<Wallet, 'balance'>>;

type DewState = {
    balance: number | null;
    version: number;
    loadedVersion: number | null;
};

let state: DewState = { balance: null, version: 0, loadedVersion: null };
let inFlightVersion: number | null = null;
let requestSeq = 0;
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
    const nextLoaded = balance === null ? null : state.version;
    if (state.balance === balance && state.loadedVersion === nextLoaded) return;
    state = { ...state, balance, loadedVersion: nextLoaded };
    if (balance === null) {
        inFlightVersion = null;
        requestSeq++;
    }
    notify();
}

export function invalidateDewBalance(): void {
    inFlightVersion = null;
    requestSeq++;
    state = { ...state, version: state.version + 1, loadedVersion: null };
    notify();
}

export function resetDewBalance(): void {
    inFlightVersion = null;
    requestSeq++;
    if (
        state.balance === null &&
        state.version === 0 &&
        state.loadedVersion === null
    )
        return;
    state = { balance: null, version: state.version + 1, loadedVersion: null };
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
 * refetching on every navigation.
 */
export function useDewBalance({
    signedIn,
    loadWallet,
    fetch = true,
}: {
    signedIn: boolean;
    loadWallet?: DewWalletLoader | null;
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
        if (state.loadedVersion === version || inFlightVersion === version) {
            return;
        }
        const loader = loaderRef.current;
        if (!loader) return;
        inFlightVersion = version;
        const seq = ++requestSeq;
        loader()
            .then((wallet) => {
                if (inFlightVersion === version) inFlightVersion = null;
                if (seq !== requestSeq) return;
                state = {
                    ...state,
                    balance: wallet.balance,
                    loadedVersion: version,
                };
                notify();
            })
            .catch(() => {
                if (inFlightVersion === version) inFlightVersion = null;
                if (seq !== requestSeq) return;
                state = {
                    ...state,
                    balance: null,
                    loadedVersion: version,
                };
                notify();
            });
    }, [fetch, signedIn, hasLoader, version]);

    return signedIn ? balance : null;
}
