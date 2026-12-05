// @vitest-environment jsdom
import { createElement, useState } from 'react';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { CheckinSession } from '../../../../shared/contracts';
import {
    hasUnsavedDraftChanges,
    IDLE_NAVIGATION_BLOCKER,
    isDraftLeaveLoss,
    isPreviewLeaveLoss,
    NavigationGuard,
    type NavigationBlockerState,
} from '../../../src/app/navigationGuard';

function makeSession(overrides: Partial<CheckinSession> = {}): CheckinSession {
    return {
        id: 'sess-1',
        entryDate: '2026-12-05',
        revision: 1,
        categories: [],
        questions: [],
        answers: [{ questionId: 'q1', choiceId: 'c1' }],
        note: 'Steady day',
        ...overrides,
    } as CheckinSession;
}

afterEach(() => {
    cleanup();
});

describe('isPreviewLeaveLoss', () => {
    it('does not block navigations that preserve the unsaved preview', () => {
        expect(
            isPreviewLeaveLoss(
                { pathname: '/dashboard', search: '?session=s1&preview=p1' },
                's1',
                'p1',
            ),
        ).toBe(false);
        expect(
            isPreviewLeaveLoss(
                {
                    pathname: '/dashboard',
                    search: '?session=s1&preview=p1&buildChanged=1',
                },
                's1',
                'p1',
            ),
        ).toBe(false);
        expect(
            isPreviewLeaveLoss(
                { pathname: '/checkin', search: '?session=s1' },
                's1',
                'p1',
            ),
        ).toBe(false);
        expect(
            isPreviewLeaveLoss(
                {
                    pathname: '/login',
                    search: `?returnTo=${encodeURIComponent('/dashboard?session=s1&preview=p1')}`,
                },
                's1',
                'p1',
            ),
        ).toBe(false);
        expect(
            isPreviewLeaveLoss(
                {
                    pathname: '/welcome',
                    search: `?returnTo=${encodeURIComponent('/dashboard?session=s1&preview=p1')}`,
                },
                's1',
                'p1',
            ),
        ).toBe(false);
    });

    it('blocks navigations that would abandon the unsaved preview', () => {
        expect(
            isPreviewLeaveLoss(
                { pathname: '/camp-pack', search: '' },
                's1',
                'p1',
            ),
        ).toBe(true);
        expect(
            isPreviewLeaveLoss(
                { pathname: '/mimu-forms', search: '' },
                's1',
                'p1',
            ),
        ).toBe(true);
        expect(
            isPreviewLeaveLoss(
                { pathname: '/dashboard', search: '' },
                's1',
                'p1',
            ),
        ).toBe(true);
        expect(
            isPreviewLeaveLoss(
                { pathname: '/dashboard', search: '?id=saved-1' },
                's1',
                'p1',
            ),
        ).toBe(true);
        expect(
            isPreviewLeaveLoss(
                { pathname: '/checkin', search: '' },
                's1',
                'p1',
            ),
        ).toBe(true);
        expect(
            isPreviewLeaveLoss({ pathname: '/login', search: '' }, 's1', 'p1'),
        ).toBe(true);
    });
});

describe('hasUnsavedDraftChanges and isDraftLeaveLoss', () => {
    it('reports false when draft matches the last persisted session', () => {
        const session = makeSession();
        expect(
            hasUnsavedDraftChanges(
                session,
                [{ questionId: 'q1', choiceId: 'c1' }],
                'Steady day',
                false,
            ),
        ).toBe(false);
        expect(hasUnsavedDraftChanges(null, [], '', true)).toBe(false);
    });

    it('reports true for pending saves, edited notes, or changed answers', () => {
        const session = makeSession();
        expect(
            hasUnsavedDraftChanges(
                session,
                [{ questionId: 'q1', choiceId: 'c1' }],
                'Steady day',
                true,
            ),
        ).toBe(true);
        expect(
            hasUnsavedDraftChanges(
                session,
                [{ questionId: 'q1', choiceId: 'c1' }],
                'Updated note',
                false,
            ),
        ).toBe(true);
        expect(
            hasUnsavedDraftChanges(
                session,
                [{ questionId: 'q1', choiceId: 'c2' }],
                'Steady day',
                false,
            ),
        ).toBe(true);
        expect(
            hasUnsavedDraftChanges(
                session,
                [
                    { questionId: 'q1', choiceId: 'c1' },
                    { questionId: 'q2', choiceId: 'c3' },
                ],
                'Steady day',
                false,
            ),
        ).toBe(true);
    });

    it('detects leaving a draft session versus staying on the same session', () => {
        expect(
            isDraftLeaveLoss(
                { pathname: '/checkin', search: '?session=sess-1' },
                'sess-1',
            ),
        ).toBe(false);
        expect(
            isDraftLeaveLoss(
                { pathname: '/checkin', search: '?session=sess-2' },
                'sess-1',
            ),
        ).toBe(true);
        expect(isDraftLeaveLoss({ pathname: '/', search: '' }, 'sess-1')).toBe(
            true,
        );
    });
});

describe('NavigationGuard with data router', () => {
    function GuardedScreen({ dirty }: { dirty: boolean }) {
        const [blocker, setBlocker] = useState<NavigationBlockerState>(
            IDLE_NAVIGATION_BLOCKER,
        );
        return createElement(
            'div',
            null,
            createElement(NavigationGuard, {
                warnBeforeUnload: dirty,
                shouldBlock: (next) => dirty && next.pathname !== '/safe',
                onStateChange: setBlocker,
            }),
            createElement('h1', null, 'Guarded'),
            createElement(Link, { to: '/other' }, 'Go other'),
            createElement(Link, { to: '/safe' }, 'Go safe'),
            blocker.state === 'blocked' &&
                createElement(
                    'div',
                    { role: 'dialog' },
                    createElement('p', null, 'Confirm leave'),
                    createElement(
                        'button',
                        { type: 'button', onClick: () => blocker.proceed?.() },
                        'Leave',
                    ),
                    createElement(
                        'button',
                        { type: 'button', onClick: () => blocker.reset?.() },
                        'Stay',
                    ),
                ),
        );
    }

    it('blocks loss-causing navigation, lets user stay or leave, and skips safe routes', async () => {
        const router = createMemoryRouter(
            [
                {
                    path: '/start',
                    element: createElement(GuardedScreen, { dirty: true }),
                },
                {
                    path: '/other',
                    element: createElement('h1', null, 'Other page'),
                },
                {
                    path: '/safe',
                    element: createElement('h1', null, 'Safe page'),
                },
            ],
            { initialEntries: ['/start'] },
        );
        render(createElement(RouterProvider, { router }));

        fireEvent.click(screen.getByText('Go other'));
        expect(await screen.findByText('Confirm leave')).toBeTruthy();

        fireEvent.click(screen.getByText('Stay'));
        expect(screen.queryByText('Confirm leave')).toBeNull();
        expect(screen.getByText('Guarded')).toBeTruthy();

        fireEvent.click(screen.getByText('Go other'));
        expect(await screen.findByText('Confirm leave')).toBeTruthy();

        fireEvent.click(screen.getByText('Leave'));
        expect(await screen.findByText('Other page')).toBeTruthy();
    });

    it('does not prompt on safe routes even while dirty', async () => {
        const router = createMemoryRouter(
            [
                {
                    path: '/start',
                    element: createElement(GuardedScreen, { dirty: true }),
                },
                {
                    path: '/safe',
                    element: createElement('h1', null, 'Safe page'),
                },
            ],
            { initialEntries: ['/start'] },
        );
        render(createElement(RouterProvider, { router }));

        fireEvent.click(screen.getByText('Go safe'));
        expect(await screen.findByText('Safe page')).toBeTruthy();
    });
});
