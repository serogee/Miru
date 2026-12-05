import { useSyncExternalStore } from 'react';
import type { Theme } from '../../../shared/contracts';

export type ResolvedTheme = 'light' | 'mixed' | 'dark';

/** The theme new visitors and accounts start with. */
export const DEFAULT_THEME: Theme = 'mixed';

export const THEME_STORAGE_KEY = 'miru-theme-choice';

/**
 * Before mixed existed, 'light' under this key meant the look that mixed has
 * now. Read it once as a fallback so returning visitors keep their look.
 */
export const LEGACY_THEME_STORAGE_KEY = 'miru-theme';

/**
 * Semantic paper surface and text tokens mirrored in client/src/style.css.
 * Kept here so unit tests verify WCAG AA 4.5:1 contrast across every theme.
 */
export const THEME_TOKENS = {
    light: {
        paper: '#fbfaf0',
        paperRaised: '#ffffff',
        paperSunken: '#eef1df',
        paperAccent: '#e3ecce',
        paperWarn: '#fff1e2',
        paperInk: '#153d3c',
        paperMuted: '#4a6257',
        paperAccentInk: '#215149',
        paperWarnInk: '#703d2d',
        paperBorder: '#c6d3ae',
        paperSubtleBorder: '#dfe6cf',
        paperInputBorder: '#73866a',
        paperWarnBorder: '#a96751',
        barTrack: '#dfe6cf',
        barFill: '#346757',
        paperPrimary: '#2d6254',
        paperPrimaryInk: '#f7f6e8',
        trendRest: '#21634a',
        trendFeelings: '#356a8a',
        trendPressure: '#9a4e3c',
        trendEnergy: '#806a18',
        trendMovement: '#2f7773',
        trendFoodDrinks: '#76527d',
        trendAccess: '#4f6470',
    },
    mixed: {
        paper: '#f4f3df',
        paperRaised: '#faf9ed',
        paperSunken: '#e8edd9',
        paperAccent: '#e3ecce',
        paperWarn: '#fff1e2',
        paperInk: '#153d3c',
        paperMuted: '#385247',
        paperAccentInk: '#215149',
        paperWarnInk: '#703d2d',
        paperBorder: '#b6c59b',
        paperSubtleBorder: '#c6d3ae',
        paperInputBorder: '#73866a',
        paperWarnBorder: '#a96751',
        barTrack: '#d9e5cf',
        barFill: '#346757',
        paperPrimary: '#2d6254',
        paperPrimaryInk: '#f4f3df',
        trendRest: '#21634a',
        trendFeelings: '#356a8a',
        trendPressure: '#9a4e3c',
        trendEnergy: '#806a18',
        trendMovement: '#2f7773',
        trendFoodDrinks: '#76527d',
        trendAccess: '#4f6470',
    },
    dark: {
        paper: '#0d373b',
        paperRaised: '#07282c',
        paperSunken: '#124347',
        paperAccent: '#185154',
        paperWarn: '#2b1a18',
        paperInk: '#f4f3df',
        paperMuted: '#c4d7c7',
        paperAccentInk: '#c6e6a8',
        paperWarnInk: '#f6cfc2',
        paperBorder: '#496b60',
        paperSubtleBorder: '#3a5d54',
        paperInputBorder: '#496b60',
        paperWarnBorder: '#c78671',
        barTrack: '#1a4b4c',
        barFill: '#9fcf8f',
        paperPrimary: '#c6e6a8',
        paperPrimaryInk: '#153d3c',
        trendRest: '#7fd1a6',
        trendFeelings: '#8cc3e8',
        trendPressure: '#f0a08c',
        trendEnergy: '#e2c766',
        trendMovement: '#73cfc8',
        trendFoodDrinks: '#d3a6dc',
        trendAccess: '#a9bccb',
    },
} as const;

const listeners = new Set<() => void>();

function isTheme(value: unknown): value is Theme {
    return (
        value === 'light' ||
        value === 'mixed' ||
        value === 'dark' ||
        value === 'system'
    );
}

export function readStoredTheme(): Theme | null {
    try {
        if (typeof localStorage === 'undefined') return null;
        const value = localStorage.getItem(THEME_STORAGE_KEY);
        if (isTheme(value)) return value;
        const legacy = localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
        if (legacy === 'light') return 'mixed';
        return legacy === 'dark' || legacy === 'system' ? legacy : null;
    } catch {
        return null;
    }
}

export function readThemeChoice(fallback: Theme = DEFAULT_THEME): Theme {
    return readStoredTheme() ?? fallback;
}

/**
 * Resolves 'system' using prefers-color-scheme, preferring 'dark' whenever
 * an explicit light preference is not active.
 */
export function resolveTheme(choice: Theme): ResolvedTheme {
    if (choice === 'light' || choice === 'mixed' || choice === 'dark')
        return choice;
    if (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function'
    ) {
        return window.matchMedia('(prefers-color-scheme: light)').matches
            ? 'light'
            : 'dark';
    }
    return 'dark';
}

export function applyTheme(choice: Theme = readThemeChoice()): ResolvedTheme {
    const resolved = resolveTheme(choice);
    if (typeof document !== 'undefined') {
        document.documentElement.dataset.theme = resolved;
    }
    return resolved;
}

function notifyThemeListeners() {
    listeners.forEach((listener) => listener());
}

export function setStoredTheme(choice: Theme): ResolvedTheme {
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(THEME_STORAGE_KEY, choice);
            localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
        }
    } catch {
        // Ignore storage failures in restricted browser contexts.
    }
    const resolved = applyTheme(choice);
    notifyThemeListeners();
    return resolved;
}

let browserListenersInstalled = false;

/**
 * Installs one system-preference listener and one storage listener for the
 * whole page. Components never add their own, so a component that
 * re-subscribes cannot miss a change made while it was unsubscribed.
 */
function installBrowserListeners() {
    if (browserListenersInstalled || typeof window === 'undefined') return;
    browserListenersInstalled = true;

    const sync = () => {
        applyTheme();
        notifyThemeListeners();
    };
    window.addEventListener('storage', (event: StorageEvent) => {
        if (
            event.key === null ||
            event.key === THEME_STORAGE_KEY ||
            event.key === LEGACY_THEME_STORAGE_KEY
        )
            sync();
    });
    if (typeof window.matchMedia === 'function') {
        window
            .matchMedia('(prefers-color-scheme: light)')
            .addEventListener?.('change', sync);
    }
    applyTheme();
}

export function subscribeTheme(listener: () => void): () => void {
    installBrowserListeners();
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/**
 * The stored choice and the system preference, as one comparable value.
 * React re-reads it whenever a component subscribes, so a change that
 * happened between two subscriptions is still picked up.
 */
export function getThemeSnapshot(): string {
    return `${readStoredTheme() ?? ''}|${resolveTheme('system')}`;
}

function getServerThemeSnapshot(): string {
    return '|dark';
}

export function useTheme(fallback: Theme = DEFAULT_THEME) {
    useSyncExternalStore(
        subscribeTheme,
        getThemeSnapshot,
        getServerThemeSnapshot,
    );
    const choice = readThemeChoice(fallback);
    return {
        choice,
        resolved: resolveTheme(choice),
        setChoice: setStoredTheme,
    };
}

export function useResolvedTheme(
    fallback: Theme = DEFAULT_THEME,
): ResolvedTheme {
    return useTheme(fallback).resolved;
}
