// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    applyTheme,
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

    it('defaults to system and prefers dark unless light is explicitly preferred', () => {
        expect(readThemeChoice()).toBe('system');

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
    });

    it('meets WCAG AA 4.5:1 contrast for every text token on its surfaces in light and dark themes', () => {
        for (const mode of ['light', 'dark'] as const) {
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
});
