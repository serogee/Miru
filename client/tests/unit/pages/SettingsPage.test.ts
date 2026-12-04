// @vitest-environment jsdom
import { createElement } from 'react';
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('SettingsPage preferences', () => {
    beforeEach(() => {
        vi.resetModules();
    });

    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('toggles Dark mode and saves theme preference', async () => {
        const savePreferences = vi.fn(async (preferences) => preferences);
        const setAccount = vi.fn();
        const account = {
            signedIn: true,
            demo: true,
            mode: 'demo' as const,
            capabilities: {
                authProviders: ['demo' as const],
                sampleSeeding: true,
                demoImpersonation: true,
            },
            displayName: 'Reader',
            profileRevision: 0,
            preferences: {
                weekStartsOn: 1,
                reducedMotion: false,
                suggestions: false,
                autoAdvance: true,
                bodyProportion: 'original' as const,
                theme: 'light' as const,
                timeZone: 'UTC',
            },
            setupStatus: 'completed' as const,
            needsProfileSetup: false,
        };

        vi.doMock('../../../src/app/Services', () => ({
            useOptionalPreferences: () => account.preferences,
            useServices: () => ({
                api: { savePreferences },
                account,
                signedIn: true,
                isDemo: true,
                liveSignedIn: false,
                authLoading: false,
                accountLoading: false,
                refreshAccount: vi.fn(async () => {}),
                setAccount,
                signOut: vi.fn(async () => {}),
            }),
        }));

        const { SettingsPage } =
            await import('../../../src/pages/AccountPages');
        render(createElement(MemoryRouter, null, createElement(SettingsPage)));

        const toggle = screen.getByRole('switch', { name: /Dark mode/i });
        expect(toggle.getAttribute('aria-checked')).toBe('false');

        fireEvent.click(toggle);
        expect(toggle.getAttribute('aria-checked')).toBe('true');

        const tzSelect = screen.getByLabelText('Time zone');
        expect(tzSelect.getAttribute('data-value')).toBe('UTC');
        fireEvent.click(tzSelect);
        fireEvent.click(screen.getByRole('option', { name: 'Asia/Manila' }));
        expect(tzSelect.getAttribute('data-value')).toBe('Asia/Manila');

        fireEvent.click(
            screen.getByRole('button', { name: 'Save preferences' }),
        );

        await waitFor(() => {
            expect(savePreferences).toHaveBeenCalledWith(
                expect.objectContaining({
                    theme: 'dark',
                    timeZone: 'Asia/Manila',
                }),
            );
        });
        expect(setAccount).toHaveBeenCalledWith(
            expect.objectContaining({
                preferences: expect.objectContaining({
                    theme: 'dark',
                    timeZone: 'Asia/Manila',
                }),
            }),
        );
    });
});
