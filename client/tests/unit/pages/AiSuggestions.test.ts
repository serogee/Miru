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
import type { ChatTurn } from '../../../src/lib/ai';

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
            sendChatTurn: vi.fn(),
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
            sendChatTurn: vi.fn(),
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
        expect(screen.getByText(/Report this response/i)).toBeTruthy();
        expect(screen.queryByText(/AI-generated/i)).toBeNull();
    });

    it('renders apostrophes and ampersands as plain text without HTML entities', async () => {
        vi.doMock('../../../src/lib/ai', () => ({
            REPORTED_MESSAGE: 'Thanks for letting us know.',
            sendChatTurn: vi.fn(),
            requestSuggestions: vi.fn(async () => ({
                status: 'ok' as const,
                intro: "Here's a calm & steady plan.",
                suggestions: [
                    "Don't rush — rest & relax <today>.",
                    'Keep water & meals steady.',
                ],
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
            expect(
                screen.getByText("Here's a calm & steady plan."),
            ).toBeTruthy(),
        );
        expect(
            screen.getByText("Don't rush — rest & relax <today>."),
        ).toBeTruthy();
        expect(screen.queryByText(/&#39;|&amp;|&lt;/)).toBeNull();
    });

    it('shows the safe fallback when the endpoint reports blocked', async () => {
        vi.doMock('../../../src/lib/ai', () => ({
            REPORTED_MESSAGE: 'Thanks for letting us know.',
            sendChatTurn: vi.fn(),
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
            sendChatTurn: vi.fn(),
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

    it('opens the chat pill and streams a follow-up reply into the card', async () => {
        const sendChatTurn = vi.fn(
            async (
                _record: unknown,
                _transcript: ChatTurn[],
                onDelta: (text: string) => void,
            ) => {
                onDelta('A short ');
                onDelta('walk might help.');
                return { status: 'ok', text: 'A short walk might help.' };
            },
        );
        vi.doMock('../../../src/lib/ai', () => ({
            REPORTED_MESSAGE: 'Thanks for letting us know.',
            requestSuggestions: vi.fn(async () => fakeSuggestions),
            sendChatTurn,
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
            expect(
                screen.getByText(fakeSuggestions.suggestions[0]!),
            ).toBeTruthy(),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
        expect(screen.getByLabelText('AI chat messages')).toBeTruthy();
        expect(
            screen.getByText(/A few gentle ideas for your week/),
        ).toBeTruthy();
        const input = screen.getByLabelText(
            'Message the AI',
        ) as HTMLInputElement;
        fireEvent.change(input, { target: { value: 'What else can I try?' } });
        fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
        await waitFor(() =>
            expect(screen.getByText(/A short walk might help/)).toBeTruthy(),
        );
        expect(sendChatTurn).toHaveBeenCalledTimes(1);
        const turns = (sendChatTurn as ReturnType<typeof vi.fn>).mock
            .calls[0]![1];
        expect(turns[0].role).toBe('assistant');
        expect(turns.at(-1)).toEqual({
            role: 'user',
            text: 'What else can I try?',
        });
    });

    it('renders a crisis reply and allows local reporting of chat messages', async () => {
        const sendChatTurn = vi.fn(
            async (
                _record: unknown,
                _transcript: ChatTurn[],
                onDelta: (text: string) => void,
            ) => {
                onDelta('Please reach out to someone you trust.');
                return {
                    status: 'fallback',
                    reason: 'crisis',
                    text: 'Please reach out to someone you trust.',
                };
            },
        );
        vi.doMock('../../../src/lib/ai', () => ({
            REPORTED_MESSAGE: 'Thanks for letting us know.',
            requestSuggestions: vi.fn(async () => fakeSuggestions),
            sendChatTurn,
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
            expect(
                screen.getByText(fakeSuggestions.suggestions[0]!),
            ).toBeTruthy(),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
        fireEvent.change(screen.getByLabelText('Message the AI'), {
            target: { value: 'I feel unsafe' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
        await waitFor(() =>
            expect(
                screen.getByText(/Please reach out to someone you trust/),
            ).toBeTruthy(),
        );
        const reports = screen.getAllByRole('button', { name: 'Report reply' });
        expect(reports.length).toBeGreaterThan(0);
        fireEvent.click(reports[0]!);
        expect(screen.getByText('Thanks for letting us know.')).toBeTruthy();
    });
});
