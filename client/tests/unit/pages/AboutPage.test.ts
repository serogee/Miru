// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function mockServices(isDemo: boolean, theme?: 'light' | 'dark') {
    const preferences = {
        weekStartsOn: 1,
        reducedMotion: false,
        suggestions: false,
        autoAdvance: true,
        bodyProportion: 'original' as const,
        theme: theme ?? ('light' as const),
    };
    vi.doMock('../../../src/app/Services', () => ({
        useOptionalPreferences: () => (theme ? preferences : null),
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
                      preferences,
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
        localStorage.clear();
        delete document.documentElement.dataset.theme;
    });
    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('renders Field Dossier heading, featured animated Mimu, contributors, built-with icons, and system-dark default', async () => {
        mockServices(false);
        const { AboutPage } = await import('../../../src/pages/AboutPage');
        render(createElement(MemoryRouter, null, createElement(AboutPage)));

        const main = screen.getByRole('main');
        expect(main.getAttribute('data-about-theme')).toBe('dark');
        expect(main.textContent).not.toMatch(/[\u2014\u2013\u00B7]/);
        expect(
            screen.getByRole('heading', { name: 'About the project.' }),
        ).toBeTruthy();
        expect(screen.getByText('28 check-in questions')).toBeTruthy();
        expect(screen.getByText('DOSSIER #001')).toBeTruthy();
        expect(screen.getByText('Mimu Clearing')).toBeTruthy();
        expect(
            screen.getByRole('heading', { name: 'Meet the team' }),
        ).toBeTruthy();
        expect(screen.getByText('@mimu')).toBeTruthy();
        expect(
            screen.getByRole('img', { name: 'Animated blue Mimu mascot.' }),
        ).toBeTruthy();
        expect(
            screen.getByRole('link', { name: '@serogee' }).getAttribute('href'),
        ).toBe('https://github.com/serogee');
        expect(
            screen
                .getByRole('link', { name: '@lazyroldy' })
                .getAttribute('href'),
        ).toBe('https://github.com/lazyroldy');
        expect(
            screen.getByRole('link', { name: '@FrnzV' }).getAttribute('href'),
        ).toBe('https://github.com/FrnzV');
        expect(screen.getByText('Lead')).toBeTruthy();
        expect(screen.getByText('AI & Backend')).toBeTruthy();
        expect(screen.getByText('Art, Flow & QA')).toBeTruthy();
        expect(
            screen.getByRole('heading', { name: 'Our manifesto' }),
        ).toBeTruthy();
        expect(screen.getByRole('img', { name: 'React' })).toBeTruthy();
        expect(screen.getByRole('img', { name: 'TypeScript' })).toBeTruthy();
        expect(screen.getByRole('img', { name: 'Tailwind CSS' })).toBeTruthy();
        expect(screen.getByRole('img', { name: 'Supabase' })).toBeTruthy();
        expect(
            screen.getByRole('link', { name: 'Privacy' }).getAttribute('href'),
        ).toBe('/privacy');
        expect(
            screen
                .getByRole('link', { name: 'Back to Miru' })
                .getAttribute('href'),
        ).toBe('/');
    });

    it('falls back to initials when a contributor GitHub avatar fails to load', async () => {
        mockServices(false);
        const { AboutPage } = await import('../../../src/pages/AboutPage');
        render(createElement(MemoryRouter, null, createElement(AboutPage)));

        const avatar = screen.getByAltText('@serogee GitHub avatar');
        fireEvent.error(avatar);
        expect(screen.getByLabelText('@serogee initials').textContent).toBe(
            'SG',
        );
    });

    it('adapts dossier badge and copy for demo mode', async () => {
        mockServices(true);
        const { AboutPage } = await import('../../../src/pages/AboutPage');
        render(createElement(MemoryRouter, null, createElement(AboutPage)));

        expect(screen.getByText('Demo preview')).toBeTruthy();
        expect(screen.getByText(/local development demo/i)).toBeTruthy();
    });

    it('renders semantic token surfaces and dark theme when account preference is dark', async () => {
        mockServices(false, 'dark');
        const { AboutPage } = await import('../../../src/pages/AboutPage');
        render(createElement(MemoryRouter, null, createElement(AboutPage)));

        expect(screen.getByRole('main').getAttribute('data-about-theme')).toBe(
            'dark',
        );
        expect(
            screen.getByText('@mimu').closest('article')?.className,
        ).toContain('bg-paper');
        expect(
            screen.getByText('DOSSIER #001').closest('aside')?.className,
        ).toContain('bg-paper');
    });
});
