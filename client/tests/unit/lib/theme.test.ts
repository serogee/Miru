// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    applyTheme,
    LEGACY_THEME_STORAGE_KEY,
    readThemeChoice,
    resolveTheme,
    setStoredTheme,
    THEME_STORAGE_KEY,
    THEME_TOKENS,
} from '../../../src/lib/theme';

function srgbChannel(hexByte: number): number {
    const channel = hexByte / 255;
    return channel <= 0.03928
        ? channel / 12.92
        : Math.pow((channel + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: string): number {
    const clean = hex.replace('#', '');
    const r = srgbChannel(parseInt(clean.slice(0, 2), 16));
    const g = srgbChannel(parseInt(clean.slice(2, 4), 16));
    const b = srgbChannel(parseInt(clean.slice(4, 6), 16));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foreground: string, background: string): number {
    const l1 = relativeLuminance(foreground);
    const l2 = relativeLuminance(background);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
}

function mockMatchMedia(prefersLight: boolean) {
    Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: vi.fn((query: string) => ({
            matches:
                query === '(prefers-color-scheme: light)'
                    ? prefersLight
                    : !prefersLight,
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        })),
    });
}

describe('theme utilities and semantic token contrast', () => {
    const originalMatchMedia = window.matchMedia;

    beforeEach(() => {
        localStorage.clear();
        delete document.documentElement.dataset.theme;
    });

    afterEach(() => {
        Object.defineProperty(window, 'matchMedia', {
            configurable: true,
            value: originalMatchMedia,
        });
    });

    it('defaults to mixed and resolves system to dark unless light is explicitly preferred', () => {
        expect(readThemeChoice()).toBe('mixed');
        expect(applyTheme()).toBe('mixed');
        expect(document.documentElement.dataset.theme).toBe('mixed');

        localStorage.setItem(THEME_STORAGE_KEY, 'system');
        mockMatchMedia(false);
        expect(resolveTheme('system')).toBe('dark');
        expect(applyTheme()).toBe('dark');
        expect(document.documentElement.dataset.theme).toBe('dark');

        mockMatchMedia(true);
        expect(resolveTheme('system')).toBe('light');
        expect(applyTheme()).toBe('light');
        expect(document.documentElement.dataset.theme).toBe('light');
    });

    it('persists explicit light and dark choices to localStorage and data-theme', () => {
        mockMatchMedia(true);
        expect(setStoredTheme('dark')).toBe('dark');
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
        expect(document.documentElement.dataset.theme).toBe('dark');

        expect(setStoredTheme('light')).toBe('light');
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
        expect(document.documentElement.dataset.theme).toBe('light');

        expect(setStoredTheme('mixed')).toBe('mixed');
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('mixed');
        expect(document.documentElement.dataset.theme).toBe('mixed');
    });

    it('reads the old light choice as mixed and drops the old key on the next save', () => {
        localStorage.setItem(LEGACY_THEME_STORAGE_KEY, 'light');
        expect(readThemeChoice()).toBe('mixed');
        expect(applyTheme()).toBe('mixed');

        localStorage.setItem(LEGACY_THEME_STORAGE_KEY, 'dark');
        expect(readThemeChoice()).toBe('dark');

        setStoredTheme('light');
        expect(localStorage.getItem(LEGACY_THEME_STORAGE_KEY)).toBeNull();
        expect(readThemeChoice()).toBe('light');
    });

    it('meets WCAG AA 4.5:1 contrast for every text token on its surfaces in every theme', () => {
        for (const mode of ['light', 'mixed', 'dark'] as const) {
            const t = THEME_TOKENS[mode];
            const pairs: Array<[string, string, string]> = [
                ['paperInk on paper', t.paperInk, t.paper],
                ['paperInk on paperRaised', t.paperInk, t.paperRaised],
                ['paperInk on paperSunken', t.paperInk, t.paperSunken],
                ['paperInk on paperAccent', t.paperInk, t.paperAccent],
                ['paperMuted on paper', t.paperMuted, t.paper],
                ['paperMuted on paperRaised', t.paperMuted, t.paperRaised],
                ['paperMuted on paperSunken', t.paperMuted, t.paperSunken],
                ['paperAccentInk on paper', t.paperAccentInk, t.paper],
                [
                    'paperAccentInk on paperRaised',
                    t.paperAccentInk,
                    t.paperRaised,
                ],
                [
                    'paperAccentInk on paperSunken',
                    t.paperAccentInk,
                    t.paperSunken,
                ],
                [
                    'paperAccentInk on paperAccent',
                    t.paperAccentInk,
                    t.paperAccent,
                ],
                ['paperWarnInk on paperWarn', t.paperWarnInk, t.paperWarn],
                ['paperWarnInk on paper', t.paperWarnInk, t.paper],
                [
                    'paperPrimaryInk on paperPrimary',
                    t.paperPrimaryInk,
                    t.paperPrimary,
                ],
            ];
            for (const [label, fg, bg] of pairs) {
                expect(
                    contrastRatio(fg, bg),
                    `${mode} ${label} (${fg} on ${bg})`,
                ).toBeGreaterThanOrEqual(4.5);
            }
        }
    });

    it('keeps every trend line at 3:1 contrast on the chart paper in every theme', () => {
        for (const mode of ['light', 'mixed', 'dark'] as const) {
            const t = THEME_TOKENS[mode];
            const lines = {
                rest: t.trendRest,
                feelings: t.trendFeelings,
                pressure: t.trendPressure,
                energy: t.trendEnergy,
                movement: t.trendMovement,
                foodDrinks: t.trendFoodDrinks,
                access: t.trendAccess,
            };
            for (const [label, color] of Object.entries(lines)) {
                expect(
                    contrastRatio(color, t.paper),
                    `${mode} ${label} (${color} on ${t.paper})`,
                ).toBeGreaterThanOrEqual(3);
            }
        }
    });
});

describe('shared theme store', () => {
    const originalMatchMedia = window.matchMedia;
    let prefersLight = true;
    let changeListeners: Array<() => void> = [];

    beforeEach(() => {
        vi.resetModules();
        localStorage.clear();
        delete document.documentElement.dataset.theme;
        prefersLight = true;
        changeListeners = [];
        Object.defineProperty(window, 'matchMedia', {
            configurable: true,
            value: vi.fn((query: string) => ({
                get matches() {
                    return query === '(prefers-color-scheme: light)'
                        ? prefersLight
                        : !prefersLight;
                },
                media: query,
                addEventListener: (_type: string, listener: () => void) => {
                    changeListeners.push(listener);
                },
                removeEventListener: vi.fn(),
            })),
        });
    });

    afterEach(() => {
        Object.defineProperty(window, 'matchMedia', {
            configurable: true,
            value: originalMatchMedia,
        });
    });

    function changeSystemTheme(light: boolean) {
        prefersLight = light;
        changeListeners.forEach((listener) => listener());
    }

    it('installs one system listener for every subscriber', async () => {
        localStorage.setItem(THEME_STORAGE_KEY, 'system');
        const theme = await import('../../../src/lib/theme');
        const first = vi.fn();
        const second = vi.fn();
        theme.subscribeTheme(first);
        theme.subscribeTheme(second);

        expect(changeListeners).toHaveLength(1);
        changeSystemTheme(false);
        expect(first).toHaveBeenCalledTimes(1);
        expect(second).toHaveBeenCalledTimes(1);
        expect(document.documentElement.dataset.theme).toBe('dark');
    });

    it('keeps a system change made while a subscriber was resubscribing', async () => {
        localStorage.setItem(THEME_STORAGE_KEY, 'system');
        const theme = await import('../../../src/lib/theme');
        const header = vi.fn();
        theme.subscribeTheme(header);
        const unsubscribePage = theme.subscribeTheme(vi.fn());
        const before = theme.getThemeSnapshot();

        unsubscribePage();
        changeSystemTheme(false);
        theme.subscribeTheme(vi.fn());

        expect(theme.getThemeSnapshot()).not.toBe(before);
        expect(theme.resolveTheme(theme.readThemeChoice())).toBe('dark');
        expect(document.documentElement.dataset.theme).toBe('dark');
        expect(header).toHaveBeenCalledTimes(1);
    });

    it('changes the snapshot when the stored choice changes', async () => {
        const theme = await import('../../../src/lib/theme');
        const listener = vi.fn();
        theme.subscribeTheme(listener);
        const before = theme.getThemeSnapshot();

        theme.setStoredTheme('dark');

        expect(theme.getThemeSnapshot()).not.toBe(before);
        expect(listener).toHaveBeenCalledTimes(1);
        expect(document.documentElement.dataset.theme).toBe('dark');
    });
});
