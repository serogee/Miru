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
import type {
    PulseDriftResponse,
    PulseOverviewResponse,
    PulseResponse,
} from '../../../../shared/pulse';

function makePulse(overrides: Partial<PulseResponse> = {}): PulseResponse {
    return {
        demoData: true,
        minUsers: 10,
        updatedAt: '2026-12-05T08:00:00.000Z',
        wave: {
            status: 'ready',
            window: '30d',
            releaseKind: 'adult',
            smoothingDays: 7,
            distinctUsers: 96,
            totalEntries: 420,
            points: [
                {
                    date: '2026-11-28',
                    rest: 48.2,
                    feelings: 51.4,
                    pressure: 46.8,
                    energy: 49.5,
                    entries: 42,
                },
                {
                    date: '2026-12-05',
                    rest: 52.1,
                    feelings: 53.2,
                    pressure: 50.4,
                    energy: 51.9,
                    entries: 51,
                },
            ],
        },
        radar: {
            status: 'ready',
            windowLabel: '7d',
            releaseKind: 'adult',
            distinctUsers: 96,
            clearing: {
                rest: 52.1,
                feelings: 53.2,
                pressure: 50.4,
                energy: 51.9,
            },
            user: null,
        },
        summary: {
            status: 'ready',
            windowLabel: '7d',
            distinctUsers: 96,
            entries: 162,
            topForms: [
                { code: 'RPCE', name: 'Sunny', sharePct: 19 },
                { code: 'SPCD', name: 'Sleepy', sharePct: 14 },
            ],
            axisSplits: {
                rested: 55,
                positive: 61,
                calm: 50,
                energized: 53,
            },
            personalTieIn: null,
        },
        ...overrides,
    };
}

function makeOverview(
    overrides: Partial<PulseOverviewResponse> = {},
): PulseOverviewResponse {
    return {
        status: 'ready',
        source: 'ai',
        demoData: true,
        windowLabel: '7d',
        updatedAt: '2026-12-05T08:00:00.000Z',
        distinctUsers: 96,
        entries: 162,
        headline: 'Sunny led a gentle clearing week.',
        summary: 'Over half leaned rested while calm sat right at the middle.',
        highlights: [
            {
                tag: 'Weekly drift',
                text: 'Many people who started sleepy and tense felt calmer seven days later.',
            },
            {
                tag: 'Day rhythm',
                text: 'Midweek felt heavier while weekends felt noticeably lighter.',
            },
        ],
        gentleLine: 'Every check-in is just a snapshot of the past 7 days.',
        personalTieIn: null,
        ...overrides,
    };
}

function makeDrift(
    overrides: Partial<PulseDriftResponse> = {},
): PulseDriftResponse {
    return {
        status: 'ready',
        demoData: true,
        scope: 'clearing',
        requestedWindow: 'week',
        resolvedWindow: 'week',
        leftAxisLabel: '~7 days ago',
        rightAxisLabel: 'Today',
        dims: ['rest', 'pressure'],
        leans: { rest: null, feelings: null, pressure: null, energy: null },
        minUsers: 10,
        distinctUsers: 72,
        totalPairs: 72,
        foldedSmallBuckets: false,
        leftNodes: [
            { id: 'RC', label: 'Rested & Calm', count: 38, sharePct: 53 },
            { id: 'ST', label: 'Sleepy & Tense', count: 34, sharePct: 47 },
        ],
        rightNodes: [
            { id: 'RC', label: 'Rested & Calm', count: 44, sharePct: 61 },
            { id: 'ST', label: 'Sleepy & Tense', count: 28, sharePct: 39 },
        ],
        ribbons: [
            {
                from: 'RC',
                to: 'RC',
                count: 30,
                shareOfFromPct: 79,
                shareOfTotalPct: 42,
                isLatest: false,
            },
            {
                from: 'ST',
                to: 'RC',
                count: 14,
                shareOfFromPct: 41,
                shareOfTotalPct: 19,
                isLatest: false,
            },
            {
                from: 'ST',
                to: 'ST',
                count: 20,
                shareOfFromPct: 59,
                shareOfTotalPct: 28,
                isLatest: false,
            },
        ],
        latestPair: null,
        ...overrides,
    };
}

describe('PulsePage', () => {
    beforeEach(() => {
        vi.resetModules();
    });

    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('renders Field Note, Weather Wave, Radar, Drift Flow, demo badge, and supports interactive filters', async () => {
        const getPulse = vi.fn(async (input?: { release?: string }) =>
            makePulse({
                wave: {
                    ...makePulse().wave,
                    releaseKind:
                        input?.release === 'pediatric' ? 'pediatric' : 'adult',
                },
            }),
        );
        const getPulseOverview = vi.fn(async () => makeOverview());
        const getPulseDrift = vi.fn(
            async (input?: {
                scope?: string;
                leans?: { rest?: string | null };
            }) => {
                if (input?.scope === 'user') {
                    return makeDrift({
                        status: 'unauthenticated',
                        demoData: false,
                        scope: 'user',
                        leftNodes: [],
                        rightNodes: [],
                        ribbons: [],
                    });
                }
                if (input?.leans?.rest === 'S') {
                    return makeDrift({
                        status: 'filtered-too-narrow',
                        leans: {
                            rest: 'S',
                            feelings: null,
                            pressure: null,
                            energy: null,
                        },
                        leftNodes: [],
                        rightNodes: [],
                        ribbons: [],
                    });
                }
                return makeDrift();
            },
        );

        vi.doMock('../../../src/app/Services', () => ({
            asError: (reason: unknown) =>
                reason instanceof Error ? reason : new Error(String(reason)),
            useOptionalPreferences: () => null,
            useServices: () => ({
                api: { getPulse, getPulseOverview, getPulseDrift },
                account: null,
                authUser: null,
                signedIn: false,
                isDemo: true,
                signOut: vi.fn(async () => {}),
                setAccount: vi.fn(),
            }),
        }));

        const { PulsePage } = await import('../../../src/pages/PulsePage');
        render(createElement(MemoryRouter, null, createElement(PulsePage)));

        expect(
            await screen.findByText('Sunny led a gentle clearing week.'),
        ).toBeTruthy();
        expect(screen.getByText('Sample clearing data')).toBeTruthy();
        expect(
            screen.getByRole('heading', { name: 'Clearing Weather Wave' }),
        ).toBeTruthy();
        expect(
            screen.getByRole('heading', { name: 'You vs. Clearing Radar' }),
        ).toBeTruthy();
        expect(
            screen.getByRole('heading', { name: '7-Day Drift Flow' }),
        ).toBeTruthy();

        // Keep Miru prose free of em dashes, en dashes, and middle dots.
        const main = screen.getByRole('main');
        expect(main.textContent).not.toMatch(/[\u2014\u2013\u00B7]/);

        // Switch release norms to 13-17.
        fireEvent.click(screen.getByRole('button', { name: '13-17 norms' }));
        await waitFor(() => {
            expect(getPulse).toHaveBeenCalledWith(
                expect.objectContaining({ release: 'pediatric' }),
                expect.any(AbortSignal),
            );
        });

        // Add starting filter via dropdown -> renders dimension-colored pill and shows k-anonymity narrow notice.
        fireEvent.click(screen.getByRole('button', { name: /Add filter/i }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Rest: Sleepy' }));
        expect(
            await screen.findByText(/matches fewer than 10 people/i),
        ).toBeTruthy();
        expect(screen.getByText('Rest: Sleepy')).toBeTruthy();

        // Adding the opposite type for the same dimension overrides the current pill.
        fireEvent.click(screen.getByRole('button', { name: /Add filter/i }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Rest: Rested' }));
        await waitFor(() => {
            expect(getPulseDrift).toHaveBeenCalledWith(
                expect.objectContaining({
                    leans: expect.objectContaining({ rest: 'R' }),
                }),
                expect.any(AbortSignal),
            );
        });
        expect(screen.getByText('Rest: Rested')).toBeTruthy();
        expect(screen.queryByText('Rest: Sleepy')).toBeNull();

        // Removing the pill clears that filter.
        fireEvent.click(
            screen.getByRole('button', {
                name: 'Remove Rest: Rested filter',
            }),
        );
        expect(screen.queryByText('Rest: Rested')).toBeNull();

        // Switch to My drifts as guest -> shows sign-in invitation.
        fireEvent.click(screen.getByRole('button', { name: 'My drifts' }));
        expect(
            await screen.findByText(/Log in to view My drifts/i),
        ).toBeTruthy();
    });

    it('keeps the previous Drift Flow chart mounted with aria-busy while refetching dimensions', async () => {
        let resolveThreeTraitDrift:
            | ((value: PulseDriftResponse) => void)
            | null = null;
        const getPulse = vi.fn(async () => makePulse());
        const getPulseOverview = vi.fn(async () => makeOverview());
        const getPulseDrift = vi.fn((input?: { dims?: readonly string[] }) => {
            if (input?.dims?.includes('feelings')) {
                return new Promise<PulseDriftResponse>((resolve) => {
                    resolveThreeTraitDrift = resolve;
                });
            }
            return Promise.resolve(makeDrift());
        });
        const api = { getPulse, getPulseOverview, getPulseDrift };

        vi.doMock('../../../src/app/Services', () => ({
            asError: (reason: unknown) =>
                reason instanceof Error ? reason : new Error(String(reason)),
            useOptionalPreferences: () => null,
            useServices: () => ({
                api,
                account: null,
                authUser: null,
                signedIn: false,
                isDemo: true,
                signOut: vi.fn(async () => {}),
                setAccount: vi.fn(),
            }),
        }));

        const { PulsePage } = await import('../../../src/pages/PulsePage');
        render(createElement(MemoryRouter, null, createElement(PulsePage)));

        const driftSection = await waitFor(() => {
            const section = document.querySelector('[data-pulse-drift-flow]');
            expect(section?.querySelector('svg[role="img"]')).toBeTruthy();
            expect(section?.getAttribute('aria-busy')).toBe('false');
            return section!;
        });

        fireEvent.click(screen.getByRole('button', { name: 'Feelings' }));
        await waitFor(() => {
            expect(driftSection.getAttribute('aria-busy')).toBe('true');
        });
        expect(driftSection.querySelector('svg[role="img"]')).toBeTruthy();
        expect(screen.queryByText('Loading 7-Day Drift Flow...')).toBeNull();

        resolveThreeTraitDrift!(
            makeDrift({ dims: ['rest', 'feelings', 'pressure'] }),
        );
        await waitFor(() => {
            expect(driftSection.getAttribute('aria-busy')).toBe('false');
        });
    });
});
