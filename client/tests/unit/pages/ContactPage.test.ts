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

function createServicesState(
    isDemo: boolean,
    theme?: 'light' | 'dark',
    email?: string | null,
) {
    return {
        isDemo,
        signedIn: Boolean(theme || email),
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
        authUser: email ? { email, fullName: 'Reader' } : null,
        signOut: vi.fn(),
    };
}

function mockServices(
    isDemo: boolean,
    theme?: 'light' | 'dark',
    email?: string | null,
) {
    const state = { current: createServicesState(isDemo, theme, email) };
    vi.doMock('../../../src/app/Services', () => ({
        useServices: () => state.current,
    }));
    return state;
}

describe('ContactPage', () => {
    const originalClipboard = navigator.clipboard;

    beforeEach(() => {
        vi.resetModules();
        localStorage.clear();
        delete document.documentElement.dataset.theme;
    });

    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: originalClipboard,
        });
    });

    it('renders Quiet Correspondence layout, Mimu Desk rail, and system-dark default', async () => {
        mockServices(false);
        const { ContactPage } = await import('../../../src/pages/ContactPage');
        render(createElement(MemoryRouter, null, createElement(ContactPage)));

        const main = screen.getByRole('main');
        expect(main.getAttribute('data-contact-theme')).toBe('dark');
        expect(main.textContent).not.toMatch(/[\u2014\u2013\u00B7]/);
        expect(
            screen.getByRole('heading', { name: 'Write to the clearing.' }),
        ).toBeTruthy();
        expect(screen.getByText('Mimu Desk')).toBeTruthy();
        expect(screen.getByText('miru.mimu.dev@gmail.com')).toBeTruthy();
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
        ).toContain(
            'mailto:miru.mimu.dev@gmail.com?subject=%5BMiru%20-%20Bug%5D',
        );
    });

    it('hydrates email when authUser loads asynchronously without overwriting manual edits', async () => {
        const services = mockServices(false, 'light', null);
        const { ContactPage } = await import('../../../src/pages/ContactPage');
        const { rerender } = render(
            createElement(MemoryRouter, null, createElement(ContactPage)),
        );

        const input = screen.getByLabelText(
            /Email address/i,
        ) as HTMLInputElement;
        expect(input.value).toBe('');

        services.current = createServicesState(
            false,
            'light',
            'signedin@example.com',
        );
        rerender(createElement(MemoryRouter, null, createElement(ContactPage)));

        await waitFor(() => {
            expect(input.value).toBe('signedin@example.com');
        });

        fireEvent.change(input, { target: { value: 'custom@example.com' } });
        services.current = createServicesState(
            false,
            'light',
            'other@example.com',
        );
        rerender(createElement(MemoryRouter, null, createElement(ContactPage)));
        expect(input.value).toBe('custom@example.com');
    });

    it('shows a fallback alert instead of Copied when clipboard access is unavailable', async () => {
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: undefined,
        });
        mockServices(false);
        const { ContactPage } = await import('../../../src/pages/ContactPage');
        render(createElement(MemoryRouter, null, createElement(ContactPage)));

        fireEvent.click(screen.getByRole('button', { name: 'Copy email' }));
        expect(screen.getByRole('alert').textContent).toMatch(
            /Clipboard access is unavailable/i,
        );
        expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull();
    });

    it('renders semantic token surfaces across both form and rail when account preference is dark', async () => {
        mockServices(false, 'dark');
        const { ContactPage } = await import('../../../src/pages/ContactPage');
        render(createElement(MemoryRouter, null, createElement(ContactPage)));

        expect(
            screen.getByRole('main').getAttribute('data-contact-theme'),
        ).toBe('dark');
        expect(
            screen.getByText('Mimu Desk').closest('aside')?.className,
        ).toContain('bg-paper-sunken');
        expect(
            screen.getByRole('heading', { name: 'Your note' }).closest('form')
                ?.className,
        ).toContain('bg-paper');
    });
});
