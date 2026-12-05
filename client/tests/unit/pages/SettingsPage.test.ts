// @vitest-environment jsdom
import { createElement } from 'react';
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('SettingsPage preferences', () => {
    beforeEach(() => {
        vi.resetModules();
        localStorage.clear();
        delete document.documentElement.dataset.theme;
    });

    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('switches Theme choice and saves theme preference', async () => {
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
                shareAnonymousPulse: true,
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

        const lightRadio = screen.getByRole('radio', { name: 'Light' });
        const darkRadio = screen.getByRole('radio', { name: 'Dark' });
        expect(lightRadio.getAttribute('aria-checked')).toBe('true');
        expect(darkRadio.getAttribute('aria-checked')).toBe('false');
        expect(
            within(screen.getByRole('radiogroup', { name: 'Theme' }))
                .getAllByRole('radio')
                .map((radio) => radio.textContent?.trim()),
        ).toEqual(['Light', 'Mixed', 'Dark', 'System']);

        fireEvent.click(darkRadio);
        expect(darkRadio.getAttribute('aria-checked')).toBe('true');

        const tzSelect = screen.getByLabelText('Time zone');
        expect(tzSelect.getAttribute('data-value')).toBe('UTC');
        fireEvent.click(tzSelect);
        fireEvent.click(screen.getByRole('option', { name: 'Asia/Manila' }));
        expect(tzSelect.getAttribute('data-value')).toBe('Asia/Manila');

        const pulseOptOut = screen.getByRole('switch', {
            name: /Don't include my check-ins in Clearing Pulse/i,
        });
        expect(pulseOptOut.getAttribute('aria-checked')).toBe('false');
        fireEvent.click(pulseOptOut);
        expect(pulseOptOut.getAttribute('aria-checked')).toBe('true');

        fireEvent.click(
            screen.getByRole('button', { name: 'Save preferences' }),
        );

        await waitFor(() => {
            expect(savePreferences).toHaveBeenCalledWith(
                expect.objectContaining({
                    theme: 'dark',
                    timeZone: 'Asia/Manila',
                    shareAnonymousPulse: false,
                }),
            );
        });
        expect(setAccount).toHaveBeenCalledWith(
            expect.objectContaining({
                preferences: expect.objectContaining({
                    theme: 'dark',
                    timeZone: 'Asia/Manila',
                    shareAnonymousPulse: false,
                }),
            }),
        );
    });
});
