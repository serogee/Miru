// @vitest-environment jsdom
import { createElement } from 'react';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    createSupabaseMock,
    mockSupabase,
    type SupabaseMock,
} from '../helpers/supabase';

function Consumer() {
    const { useAuth } = authModule;
    const value = useAuth();
    return createElement(
        'div',
        null,
        createElement(
            'span',
            { 'data-testid': 'value' },
            value.loading ? 'loading' : (value.user?.id ?? 'guest'),
        ),
        createElement(
            'button',
            { onClick: () => void value.signInWithGoogle() },
            'sign in',
        ),
    );
}

let authModule: typeof import('../../../src/lib/auth');
let mock: SupabaseMock;

describe('AuthProvider', () => {
    beforeEach(() => {
        vi.resetModules();
        mock = createSupabaseMock();
        mockSupabase(mock);
        vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
        vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllEnvs();
        vi.doUnmock('@supabase/supabase-js');
    });

    it('starts loading, exposes the session user, and reacts to sign-in/out', async () => {
        mock.getSession.mockResolvedValue({
            data: {
                session: {
                    user: {
                        id: 'user-1',
                        email: 'a@b.com',
                        user_metadata: {
                            avatar_url: 'https://example.com/photo.jpg',
                            full_name: 'Miru Reader',
                        },
                    },
                },
            },
        });
        let authCallback: ((event: string, session: unknown) => void) | null =
            null;
        mock.onAuthStateChange.mockImplementation((cb) => {
            authCallback = cb;
            return { data: { subscription: { unsubscribe: vi.fn() } } };
        });
        authModule = await import('../../../src/lib/auth');
        let latestUser: ReturnType<typeof authModule.useAuth>['user'] = null;
        function Inspector() {
            const value = authModule.useAuth();
            latestUser = value.user;
            return createElement(Consumer);
        }
        const view = render(
            createElement(
                authModule.AuthProvider,
                null,
                createElement(Inspector),
            ),
        );
        await waitFor(() =>
            expect(view.getByTestId('value').textContent).toBe('user-1'),
        );
        expect(latestUser).toEqual({
            id: 'user-1',
            email: 'a@b.com',
            avatarUrl: 'https://example.com/photo.jpg',
            fullName: 'Miru Reader',
        });
        expect(mock.getSession).toHaveBeenCalled();
        expect(authCallback).not.toBeNull();
        await act(async () => {
            authCallback!('SIGNED_OUT', null);
        });
        expect(view.getByTestId('value').textContent).toBe('guest');
        await act(async () => {
            authCallback!('SIGNED_IN', {
                user: {
                    id: 'user-2',
                    email: 'c@d.com',
                    user_metadata: {
                        picture: 'https://example.com/pic.png',
                        name: 'Second Reader',
                    },
                },
            });
        });
        expect(view.getByTestId('value').textContent).toBe('user-2');
        expect(latestUser).toEqual({
            id: 'user-2',
            email: 'c@d.com',
            avatarUrl: 'https://example.com/pic.png',
            fullName: 'Second Reader',
        });
    });

    it('unsubscribes on unmount', async () => {
        const unsubscribe = vi.fn();
        mock.onAuthStateChange.mockReturnValue({
            data: { subscription: { unsubscribe } },
        });
        authModule = await import('../../../src/lib/auth');
        const view = render(
            createElement(
                authModule.AuthProvider,
                null,
                createElement(Consumer),
            ),
        );
        await waitFor(() => expect(mock.onAuthStateChange).toHaveBeenCalled());
        view.unmount();
        expect(unsubscribe).toHaveBeenCalled();
    });

    it('calls signInWithOAuth with provider google and preserves returnTo', async () => {
        sessionStorage.clear();
        authModule = await import('../../../src/lib/auth');
        let captured: ReturnType<typeof authModule.useAuth> | null = null;
        function Capture() {
            captured = authModule.useAuth();
            return null;
        }
        render(
            createElement(
                authModule.AuthProvider,
                null,
                createElement(Capture),
            ),
        );
        await waitFor(() => expect(mock.getSession).toHaveBeenCalled());
        await act(async () => {
            await captured!.signInWithGoogle(
                '/dashboard?session=s1&preview=p1',
            );
        });
        expect(mock.signInWithOAuth).toHaveBeenCalledWith(
            expect.objectContaining({ provider: 'google' }),
        );
        expect(authModule.consumeOAuthReturnTo()).toBe(
            '/dashboard?session=s1&preview=p1',
        );
        expect(authModule.consumeOAuthReturnTo()).toBeNull();
    });

    it('calls signOut on the Supabase client', async () => {
        let captured: ReturnType<typeof useAuthCapture> | null = null;
        function useAuthCapture() {
            return authModule.useAuth();
        }
        function Capture() {
            captured = useAuthCapture();
            return null;
        }
        authModule = await import('../../../src/lib/auth');
        render(
            createElement(
                authModule.AuthProvider,
                null,
                createElement(Capture),
            ),
        );
        await waitFor(() => expect(captured).not.toBeNull());
        await act(async () => {
            await captured!.signOut();
        });
        expect(mock.signOut).toHaveBeenCalled();
    });
});
