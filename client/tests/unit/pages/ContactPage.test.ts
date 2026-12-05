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

    it('validates empty message and prepares Gmail, Outlook, mailto, and copy actions when submitted', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        mockServices(true);
        const { ContactPage } = await import('../../../src/pages/ContactPage');
        render(createElement(MemoryRouter, null, createElement(ContactPage)));

        fireEvent.click(screen.getByRole('button', { name: 'Send note' }));
        expect(screen.getByRole('alert').textContent).toMatch(
            /Please write a short message/i,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Bug' }));
        fireEvent.change(screen.getByLabelText(/Email address/i), {
            target: { value: 'reader@example.com' },
        });
        fireEvent.change(screen.getByLabelText('Message'), {
            target: { value: 'Found a small visual glitch.' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Send note' }));

        const status = screen.getByRole('status');
        expect(status.textContent).toMatch(/Your note is ready/i);

        const gmail = screen.getByRole('link', { name: 'Open in Gmail' });
        expect(gmail.getAttribute('target')).toBe('_blank');
        expect(gmail.getAttribute('rel')).toContain('noopener');
        const gmailUrl = new URL(gmail.getAttribute('href')!);
        expect(gmailUrl.origin + gmailUrl.pathname).toBe(
            'https://mail.google.com/mail/',
        );
        expect(gmailUrl.searchParams.get('view')).toBe('cm');
        expect(gmailUrl.searchParams.get('fs')).toBe('1');
        expect(gmailUrl.searchParams.get('to')).toBe('miru.mimu.dev@gmail.com');
        expect(gmailUrl.searchParams.get('su')).toBe('[Miru - Bug]');
        expect(gmailUrl.searchParams.get('body')).toBe(
            'Found a small visual glitch.\n\nReply-to: reader@example.com',
        );

        const outlook = screen.getByRole('link', { name: 'Open in Outlook' });
        expect(outlook.getAttribute('target')).toBe('_blank');
        expect(outlook.getAttribute('rel')).toContain('noopener');
        const outlookUrl = new URL(outlook.getAttribute('href')!);
        expect(outlookUrl.origin + outlookUrl.pathname).toBe(
            'https://outlook.live.com/mail/0/deeplink/compose',
        );
        expect(outlookUrl.searchParams.get('to')).toBe(
            'miru.mimu.dev@gmail.com',
        );
        expect(outlookUrl.searchParams.get('subject')).toBe('[Miru - Bug]');
        expect(outlookUrl.searchParams.get('body')).toBe(
            'Found a small visual glitch.\n\nReply-to: reader@example.com',
        );

        expect(
            screen
                .getByRole('link', { name: 'Use my email app' })
                .getAttribute('href'),
        ).toContain(
            'mailto:miru.mimu.dev@gmail.com?subject=%5BMiru%20-%20Bug%5D',
        );

        fireEvent.click(screen.getByRole('button', { name: 'Copy message' }));
        await waitFor(() => {
            expect(writeText).toHaveBeenCalledWith(
                'Subject: [Miru - Bug]\n\nFound a small visual glitch.\n\nReply-to: reader@example.com',
            );
        });
    });

    it('puts Copy message first with a hint when the encoded compose URL exceeds 1800 characters', async () => {
        mockServices(false);
        const { ContactPage } = await import('../../../src/pages/ContactPage');
        render(createElement(MemoryRouter, null, createElement(ContactPage)));

        const longBody = 'Quiet clearing note with details. '.repeat(60);
        fireEvent.change(screen.getByLabelText('Message'), {
            target: { value: longBody },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Send note' }));

        const status = screen.getByRole('status');
        expect(status.textContent).toMatch(/may trim the end/i);
        const actions = Array.from(status.querySelectorAll('a, button')).map(
            (el) => el.textContent?.trim(),
        );
        expect(actions[0]).toBe('Copy message');
        expect(actions).toContain('Open in Gmail');
        expect(actions).toContain('Open in Outlook');
        expect(actions).toContain('Use my email app');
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
