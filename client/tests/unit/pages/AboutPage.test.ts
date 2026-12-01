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

describe('AboutPage', () => {
    beforeEach(() => {
        vi.resetModules();
    });
    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('renders Field Dossier heading, crew cards, manifesto, and light theme by default', async () => {
        mockServices(false);
        const { AboutPage } = await import('../../../src/pages/AboutPage');
        render(createElement(MemoryRouter, null, createElement(AboutPage)));

        expect(screen.getByRole('main').getAttribute('data-about-theme')).toBe(
            'light',
        );
        expect(
            screen.getByRole('heading', { name: 'About the project.' }),
        ).toBeTruthy();
        expect(screen.getByText('DOSSIER #001')).toBeTruthy();
        expect(screen.getByText('Mimu Clearing')).toBeTruthy();
        expect(
            screen.getByRole('heading', { name: 'Meet the team' }),
        ).toBeTruthy();
        expect(screen.getByText('@mimu')).toBeTruthy();
        expect(
            screen.getByRole('heading', { name: 'Our manifesto' }),
        ).toBeTruthy();
        expect(
            screen.getByRole('link', { name: 'Privacy' }).getAttribute('href'),
        ).toBe('/privacy');
        expect(
            screen
                .getByRole('link', { name: 'Back to Miru' })
                .getAttribute('href'),
        ).toBe('/');
    });

    it('adapts dossier badge and copy for demo mode', async () => {
        mockServices(true);
        const { AboutPage } = await import('../../../src/pages/AboutPage');
        render(createElement(MemoryRouter, null, createElement(AboutPage)));

        expect(screen.getByText('Demo preview')).toBeTruthy();
        expect(screen.getByText(/local development demo/i)).toBeTruthy();
    });

    it('renders dark theme when account preference is dark', async () => {
        mockServices(false, 'dark');
        const { AboutPage } = await import('../../../src/pages/AboutPage');
        render(createElement(MemoryRouter, null, createElement(AboutPage)));

        expect(screen.getByRole('main').getAttribute('data-about-theme')).toBe(
            'dark',
        );
        expect(
            screen.getByText('@mimu').closest('article')?.className,
        ).toContain('bg-[#0d373b]');
    });
});
