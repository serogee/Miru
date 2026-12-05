// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function mockServices(isDemo: boolean, theme?: 'light' | 'dark') {
    vi.doMock('../../../src/app/Services', () => ({
        useServices: () => ({
            isDemo,
            signedIn: Boolean(theme),
            account: theme
                ? {
                      signedIn: true,
                      demo: isDemo,
                      mode: isDemo ? 'demo' : 'live',
                      capabilities: {
                          authProviders: [isDemo ? 'demo' : 'google'],
                          sampleSeeding: isDemo,
                          demoImpersonation: isDemo,
                      },
                      displayName: 'Reader',
                      profileRevision: 0,
                      preferences: {
                          weekStartsOn: 1,
                          reducedMotion: false,
                          suggestions: false,
                          autoAdvance: true,
                          bodyProportion: 'original',
                          theme,
                      },
                      setupStatus: 'completed',
                      needsProfileSetup: false,
                  }
                : null,
            authUser: null,
            signOut: vi.fn(),
        }),
    }));
}

describe('PrivacyPage', () => {
    beforeEach(() => {
        vi.resetModules();
        localStorage.clear();
        delete document.documentElement.dataset.theme;
    });
    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('renders live mode heading, three separate highlight containers, sticky index, the mixed default, and AI privacy split', async () => {
        mockServices(false);
        const { PrivacyPage } = await import('../../../src/pages/PrivacyPage');
        render(createElement(MemoryRouter, null, createElement(PrivacyPage)));

        const main = screen.getByRole('main');
        expect(main.getAttribute('data-privacy-theme')).toBe('mixed');
        expect(main.textContent).not.toMatch(/[\u2014\u2013\u00B7]/);
        expect(
            screen.getByRole('heading', { name: 'About your data.' }),
        ).toBeTruthy();
        expect(screen.getByText('Live account mode')).toBeTruthy();
        expect(screen.getByAltText('Blue Mimu sitting quietly.')).toBeTruthy();

        const highlights = main.querySelector(
            '[aria-label="Privacy highlights"]',
        );
        expect(highlights?.children.length).toBe(3);
        for (const card of Array.from(highlights?.children ?? [])) {
            expect(card.className).toContain('rounded-xl');
            expect(card.className).toContain('h-full');
        }
        expect(screen.getByText('No ads or tracking scripts')).toBeTruthy();
        expect(
            screen.getByRole('navigation', { name: 'On this page' }),
        ).toBeTruthy();
        expect(
            screen.getByRole('heading', { name: '1. The short version' }),
        ).toBeTruthy();
        expect(
            screen.getByRole('heading', { name: '2. What Miru saves' }),
        ).toBeTruthy();
        expect(
            screen.getByRole('heading', { name: '3. What Mimu AI sees' }),
        ).toBeTruthy();
        expect(
            screen.getByRole('heading', {
                name: '4. Browser storage & cookies',
            }),
        ).toBeTruthy();
        expect(
            screen.getByRole('heading', {
                name: '5. Your controls & exports',
            }),
        ).toBeTruthy();
        expect(screen.getByText('Sent to Mimu AI')).toBeTruthy();
        expect(screen.getByText('Never sent to Mimu AI')).toBeTruthy();
        expect(screen.getByText(/excluding crisis exchanges/i)).toBeTruthy();
        expect(
            screen.getByRole('link', { name: 'Clearing Pulse' }),
        ).toBeTruthy();
        expect(
            screen.getByRole('link', { name: 'Manage or clear my data' }),
        ).toBeTruthy();
    });

    it('adapts copy for demo mode', async () => {
        mockServices(true);
        const { PrivacyPage } = await import('../../../src/pages/PrivacyPage');
        render(createElement(MemoryRouter, null, createElement(PrivacyPage)));

        expect(
            screen.getByRole('heading', { name: 'About your demo data.' }),
        ).toBeTruthy();
        expect(screen.getByText('Demo mode')).toBeTruthy();
        expect(screen.getByText(/local development demo/i)).toBeTruthy();
    });

    it('renders semantic token surfaces across sections and AI comparison cards when account preference is dark', async () => {
        mockServices(false, 'dark');
        const { PrivacyPage } = await import('../../../src/pages/PrivacyPage');
        render(createElement(MemoryRouter, null, createElement(PrivacyPage)));

        expect(
            screen.getByRole('main').getAttribute('data-privacy-theme'),
        ).toBe('dark');
        const summaryHeading = screen.getByRole('heading', {
            name: '1. The short version',
        });
        expect(summaryHeading.closest('article')?.className).toContain(
            'bg-paper',
        );
        const sentCard = screen.getByText('Sent to Mimu AI').closest('div');
        expect(sentCard?.className).toContain('bg-paper-accent');
        const neverCard = screen
            .getByText('Never sent to Mimu AI')
            .closest('div');
        expect(neverCard?.className).toContain('bg-paper-warn');
    });
});
