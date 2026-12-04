import { useEffect, useState } from 'react';
import type { Theme } from '../../../shared/contracts';

export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'miru-theme';

/**
 * Semantic paper surface and text tokens mirrored in client/src/style.css.
 * Kept here so unit tests verify WCAG AA 4.5:1 contrast across both themes.
 */
export const THEME_TOKENS = {
    light: {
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
    },
} as const;

const listeners = new Set<() => void>();

function isTheme(value: unknown): value is Theme {
    return value === 'light' || value === 'dark' || value === 'system';
}

export function readStoredTheme(): Theme | null {
    try {
        if (typeof localStorage === 'undefined') return null;
        const value = localStorage.getItem(THEME_STORAGE_KEY);
        return isTheme(value) ? value : null;
    } catch {
        return null;
    }
}

export function readThemeChoice(fallback: Theme = 'system'): Theme {
    return readStoredTheme() ?? fallback;
}

/**
 * Resolves 'system' using prefers-color-scheme, preferring 'dark' whenever
 * an explicit light preference is not active.
 */
export function resolveTheme(choice: Theme): ResolvedTheme {
    if (choice === 'light' || choice === 'dark') return choice;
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

export function setStoredTheme(choice: Theme): ResolvedTheme {
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(THEME_STORAGE_KEY, choice);
        }
    } catch {
        // Ignore storage failures in restricted browser contexts.
    }
    const resolved = applyTheme(choice);
    listeners.forEach((listener) => listener());
    return resolved;
}

export function useTheme(fallback: Theme = 'system') {
    const [choice, setChoiceState] = useState<Theme>(() =>
        readThemeChoice(fallback),
    );
    const [, setTick] = useState(0);

    useEffect(() => {
        setChoiceState(readThemeChoice(fallback));
    }, [fallback]);

    useEffect(() => {
        const update = () => {
            const next = readThemeChoice(fallback);
            setChoiceState(next);
            applyTheme(next);
        };
        listeners.add(update);

        const onStorage = (event: StorageEvent) => {
            if (event.key === null || event.key === THEME_STORAGE_KEY) {
                update();
            }
        };
        window.addEventListener('storage', onStorage);

        const media =
            typeof window.matchMedia === 'function'
                ? window.matchMedia('(prefers-color-scheme: light)')
                : null;
        const onMedia = () => {
            applyTheme(readThemeChoice(fallback));
            setTick((n) => n + 1);
        };
        media?.addEventListener?.('change', onMedia);

        applyTheme(readThemeChoice(fallback));
        return () => {
            listeners.delete(update);
            window.removeEventListener('storage', onStorage);
            media?.removeEventListener?.('change', onMedia);
        };
    }, [fallback]);

    const resolved = resolveTheme(choice);
    return {
        choice,
        resolved,
        setChoice: setStoredTheme,
    };
}

export function useResolvedTheme(fallback: Theme = 'system'): ResolvedTheme {
    return useTheme(fallback).resolved;
}
