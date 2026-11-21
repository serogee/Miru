// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fakeSuggestions = {
    status: 'ok' as const,
    intro: 'A few gentle ideas for your week.',
    suggestions: ['Take a short break outside.', 'Keep a steady bedtime.'],
};

const reflection = {
    id: 'w1',
    weekStart: '2026-11-16',
    weekEnd: '2026-11-22',
    createdAt: '',
    updatedAt: '',
    revision: 1,
    sample: false,
    sampleEdited: false,
    result: {
        code: 'RPTE',
        name: 'Test Mimu',
        description: 'Test',
        disclosure: 'Test',
        releaseId: 'test',
        profileRevision: 0,
        versions: {},
        dimensions: [
            {
                id: 'rest',
                label: 'Rest',
                percentage: 50,
                letter: 'R',
                answered: 4,
                total: 4,
            },
        ],
        categories: [],
        contextDimensions: [],
        contextCode: 'MFA',
        weeklyCode: 'RPTE-MFA',
        body: {
            variant: 'medium',
            source: 'default',
            reason: null,
            bmi: null,
            ageAtMeasurementDays: null,
            ageAtMeasurementMonths: null,
            ageAtMeasurementYears: 20,
            ageMethod: 'date-of-birth',
            referenceId: 'test',
        },
        artwork: { url: '/x.webp', width: 1, height: 1, alt: 'x' },
    },
} as never;

function props(signedIn: boolean) {
    return {
        record: reflection,
        preview: true,
        signedIn,
        sessionId: 's1',
        busy: false,
        buildChanged: false,
        save: async () => {},
        open: () => {},
    } as never;
}

describe('AI suggestion card in the result page', () => {
    beforeEach(() => {
        vi.resetModules();
        vi.doMock('../../../src/app/Services', () => ({
            useServices: () => ({ api: { assetUrl: (p: string) => p } }),
        }));
    });
    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/lib/ai');
        vi.doUnmock('../../../src/app/Services');
    });

    it('shows the AI notice and does not request for guests', async () => {
        const requestSuggestions = vi.fn();
        vi.doMock('../../../src/lib/ai', () => ({
            REPORTED_MESSAGE: 'Thanks for letting us know.',
            requestSuggestions,
        }));
        const { ReflectionOverview } =
            await import('../../../src/pages/ReflectionOverview');
        render(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, props(false)),
            ),
        );
        expect(
            screen.getByText(/reflection tool, not a diagnosis/i),
        ).toBeTruthy();
        expect(screen.getByText(/Log in to get suggestions/i)).toBeTruthy();
        expect(requestSuggestions).not.toHaveBeenCalled();
    });

    it('shows loading then the suggestions for signed-in users', async () => {
        vi.doMock('../../../src/lib/ai', () => ({
            REPORTED_MESSAGE: 'Thanks for letting us know.',
            requestSuggestions: vi.fn(async () => fakeSuggestions),
        }));
        const { ReflectionOverview } =
            await import('../../../src/pages/ReflectionOverview');
        render(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, props(true)),
            ),
        );
        expect(screen.getByText(/gentle ideas/i)).toBeTruthy();
        await waitFor(() =>
            expect(
                screen.getByText(fakeSuggestions.suggestions[0]!),
            ).toBeTruthy(),
        );
        expect(screen.getByText(/AI-generated/i)).toBeTruthy();
        expect(screen.getByText(/Report this response/i)).toBeTruthy();
    });

    it('shows the safe fallback when the endpoint reports blocked', async () => {
        vi.doMock('../../../src/lib/ai', () => ({
            REPORTED_MESSAGE: 'Thanks for letting us know.',
            requestSuggestions: vi.fn(async () => ({
                status: 'fallback',
                reason: 'blocked',
                intro: 'General ideas',
                suggestions: ['General tip'],
            })),
        }));
        const { ReflectionOverview } =
            await import('../../../src/pages/ReflectionOverview');
        render(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, props(true)),
            ),
        );
        await waitFor(() =>
            expect(screen.getByText('General tip')).toBeTruthy(),
        );
        expect(
            screen.getByText(/Live suggestions are unavailable/i),
        ).toBeTruthy();
    });

    it('shows an error with retry when sign-in is required', async () => {
        vi.doMock('../../../src/lib/ai', () => ({
            REPORTED_MESSAGE: 'Thanks for letting us know.',
            requestSuggestions: vi.fn(async () => ({
                status: 'error',
                message: 'Please sign in first.',
            })),
        }));
        const { ReflectionOverview } =
            await import('../../../src/pages/ReflectionOverview');
        render(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, props(true)),
            ),
        );
        await waitFor(() =>
            expect(screen.getByText('Please sign in first.')).toBeTruthy(),
        );
        expect(screen.getByText('Try again')).toBeTruthy();
    });
});
