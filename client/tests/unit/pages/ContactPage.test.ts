// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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

describe('ContactPage', () => {
    beforeEach(() => {
        vi.resetModules();
    });
    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('renders Quiet Correspondence layout, Mimu Desk rail, and light theme by default', async () => {
        mockServices(false);
        const { ContactPage } = await import('../../../src/pages/ContactPage');
        render(createElement(MemoryRouter, null, createElement(ContactPage)));

        expect(
            screen.getByRole('main').getAttribute('data-contact-theme'),
        ).toBe('light');
        expect(
            screen.getByRole('heading', { name: 'Write to the clearing.' }),
        ).toBeTruthy();
        expect(screen.getByText('Mimu Desk')).toBeTruthy();
        expect(screen.getByText('hello@miru.app')).toBeTruthy();
        expect(
            screen.getByRole('link', { name: 'About the project' }),
        ).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Privacy' })).toBeTruthy();
    });

    it('validates empty message and prepares mailto draft when submitted', async () => {
        mockServices(true);
        const { ContactPage } = await import('../../../src/pages/ContactPage');
        render(createElement(MemoryRouter, null, createElement(ContactPage)));

        fireEvent.click(screen.getByRole('button', { name: 'Send note' }));
        expect(screen.getByRole('alert').textContent).toMatch(
            /Please write a short message/i,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Bug' }));
        fireEvent.change(screen.getByLabelText('Message'), {
            target: { value: 'Found a small visual glitch.' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Send note' }));

        expect(screen.getByRole('status').textContent).toMatch(
            /Draft ready for your email app/i,
        );
        expect(
            screen
                .getByRole('link', { name: 'Open email draft' })
                .getAttribute('href'),
        ).toContain('mailto:hello@miru.app?subject=%5BMiru%20%C2%B7%20Bug%5D');
    });

    it('renders dark theme when account preference is dark', async () => {
        mockServices(false, 'dark');
        const { ContactPage } = await import('../../../src/pages/ContactPage');
        render(createElement(MemoryRouter, null, createElement(ContactPage)));

        expect(
            screen.getByRole('main').getAttribute('data-contact-theme'),
        ).toBe('dark');
        expect(
            screen.getByText('Mimu Desk').closest('aside')?.className,
        ).toContain('bg-[#0d373b]');
    });
});
