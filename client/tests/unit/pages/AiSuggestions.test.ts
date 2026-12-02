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
import type { ChatTurn } from '../../../src/integrations/contracts';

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

function mockServices(overrides: {
    requestSuggestions?: ReturnType<typeof vi.fn>;
    sendChatTurn?: ReturnType<typeof vi.fn>;
}) {
    const services = {
        api: {
            requestSuggestions:
                overrides.requestSuggestions ??
                vi.fn(async () => fakeSuggestions),
            sendChatTurn: overrides.sendChatTurn ?? vi.fn(),
        },
    };
    vi.doMock('../../../src/app/Services', () => ({
        useServices: () => services,
        useOptionalPreferences: () => null,
    }));
}

describe('AI suggestion card in the result page', () => {
    beforeEach(() => {
        vi.resetModules();
        window.sessionStorage.clear();
    });
    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('shows the AI notice and does not request for guests', async () => {
        const requestSuggestions = vi.fn();
        mockServices({ requestSuggestions });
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
        mockServices({});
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
        mockServices({
            requestSuggestions: vi.fn(async () => ({
                status: 'ok' as const,
                intro: "Here's a calm & steady plan.",
                suggestions: [
                    "Don't rush — rest & relax <today>.",
                    'Keep water & meals steady.',
                ],
            })),
        });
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
        mockServices({
            requestSuggestions: vi.fn(async () => ({
                status: 'fallback',
                reason: 'blocked',
                intro: 'General ideas',
                suggestions: ['General tip'],
            })),
        });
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
        mockServices({
            requestSuggestions: vi.fn(async () => ({
                status: 'error',
                message: 'Please sign in first.',
            })),
        });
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
                _target: unknown,
                _transcript: ChatTurn[],
                onDelta: (text: string) => void,
            ) => {
                onDelta('A short ');
                onDelta('walk might help.');
                return { status: 'ok', text: 'A short walk might help.' };
            },
        );
        mockServices({ sendChatTurn });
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
        fireEvent.click(screen.getByRole('button', { name: /Chat/i }));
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
        const turns = sendChatTurn.mock.calls[0]![1];
        expect(turns[0].role).toBe('assistant');
        expect(turns.at(-1)).toEqual({
            role: 'user',
            text: 'What else can I try?',
        });
    });

    it('renders a crisis reply and allows local reporting of chat messages', async () => {
        const sendChatTurn = vi.fn(
            async (
                _target: unknown,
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
        mockServices({ sendChatTurn });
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
        fireEvent.click(screen.getByRole('button', { name: /Chat/i }));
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

    it('caches suggestions per target across week switches and allows restoring reported ideas', async () => {
        const requestSuggestions = vi.fn(async () => fakeSuggestions);
        mockServices({ requestSuggestions });
        const { ReflectionOverview } =
            await import('../../../src/pages/ReflectionOverview');
        const secondReflection = { ...(reflection as object), id: 'w2' };
        const view = render(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, {
                    ...(props(true) as Record<string, unknown>),
                    preview: false,
                    record: reflection,
                } as never),
            ),
        );
        await waitFor(() =>
            expect(
                screen.getByText(fakeSuggestions.suggestions[0]!),
            ).toBeTruthy(),
        );
        expect(requestSuggestions).toHaveBeenCalledTimes(1);

        fireEvent.click(
            screen.getByRole('button', { name: /Report this response/i }),
        );
        expect(screen.getByText('Thanks for letting us know.')).toBeTruthy();
        fireEvent.click(
            screen.getByRole('button', { name: 'Show ideas again' }),
        );
        expect(screen.getByText(fakeSuggestions.suggestions[0]!)).toBeTruthy();

        view.rerender(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, {
                    ...(props(true) as Record<string, unknown>),
                    preview: false,
                    record: secondReflection,
                } as never),
            ),
        );
        await waitFor(() =>
            expect(requestSuggestions).toHaveBeenCalledTimes(2),
        );

        view.rerender(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, {
                    ...(props(true) as Record<string, unknown>),
                    preview: false,
                    record: reflection,
                } as never),
            ),
        );
        await waitFor(() =>
            expect(
                screen.getByText(fakeSuggestions.suggestions[0]!),
            ).toBeTruthy(),
        );
        expect(requestSuggestions).toHaveBeenCalledTimes(2);
    });

    it('persists saved reflection suggestions across remounts in sessionStorage, skips previews, and clears on sign-out', async () => {
        const requestSuggestions = vi.fn(async () => fakeSuggestions);
        mockServices({ requestSuggestions });
        const { ReflectionOverview } =
            await import('../../../src/pages/ReflectionOverview');
        const previewView = render(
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
        expect(
            window.sessionStorage.getItem('miru:ai-suggestions:v1'),
        ).toBeNull();
        previewView.unmount();

        const first = render(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, {
                    ...(props(true) as Record<string, unknown>),
                    preview: false,
                    record: reflection,
                } as never),
            ),
        );
        await waitFor(() =>
            expect(
                screen.getByText(fakeSuggestions.suggestions[0]!),
            ).toBeTruthy(),
        );
        expect(requestSuggestions).toHaveBeenCalledTimes(2);
        first.unmount();

        const second = render(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, {
                    ...(props(true) as Record<string, unknown>),
                    preview: false,
                    record: reflection,
                } as never),
            ),
        );
        expect(screen.getByText(fakeSuggestions.suggestions[0]!)).toBeTruthy();
        expect(requestSuggestions).toHaveBeenCalledTimes(2);

        second.rerender(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, {
                    ...(props(false) as Record<string, unknown>),
                    preview: false,
                    record: reflection,
                } as never),
            ),
        );
        expect(
            window.sessionStorage.getItem('miru:ai-suggestions:v1'),
        ).toBeNull();
    });

    it('collapses Form & context and the AI panel independently or together, and renders chat bubbles', async () => {
        const sendChatTurn = vi.fn(
            async (
                _target: unknown,
                _transcript: ChatTurn[],
                onDelta: (text: string) => void,
            ) => {
                onDelta('Try a calm wind-down.');
                return { status: 'ok', text: 'Try a calm wind-down.' };
            },
        );
        mockServices({ sendChatTurn });
        const { ReflectionOverview } =
            await import('../../../src/pages/ReflectionOverview');
        const { container } = render(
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

        const collapseForm = screen.getByRole('button', {
            name: 'Collapse form and context',
        }) as HTMLButtonElement;
        const collapseAi = screen.getByRole('button', {
            name: 'Collapse AI panel',
        }) as HTMLButtonElement;
        expect(collapseForm.disabled).toBe(false);
        expect(collapseAi.disabled).toBe(false);

        // Collapse Form & context: AI panel can also be collapsed simultaneously.
        fireEvent.click(collapseForm);
        expect(container.querySelectorAll('[data-stat-row]').length).toBe(0);
        expect(collapseAi.disabled).toBe(false);

        fireEvent.click(collapseAi);
        expect(screen.queryByText(fakeSuggestions.suggestions[0]!)).toBeNull();
        expect(
            screen
                .getByRole('button', { name: 'Expand form and context' })
                .getAttribute('aria-expanded'),
        ).toBe('false');
        expect(
            screen
                .getByRole('button', { name: 'Expand AI panel' })
                .getAttribute('aria-expanded'),
        ).toBe('false');

        // Re-expand AI panel, open chat, and verify assistant + user chat bubbles.
        fireEvent.click(
            screen.getByRole('button', { name: 'Expand AI panel' }),
        );
        fireEvent.click(screen.getByRole('button', { name: /Chat/i }));
        fireEvent.change(screen.getByLabelText('Message the AI'), {
            target: { value: 'Any sleep tip?' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
        await waitFor(() =>
            expect(screen.getByText('Try a calm wind-down.')).toBeTruthy(),
        );
        expect(
            container.querySelectorAll('[data-chat-bubble="assistant"]').length,
        ).toBe(2);
        expect(
            container.querySelectorAll('[data-chat-bubble="user"]').length,
        ).toBe(1);

        // Re-expand Form & context, then collapse both panels again.
        fireEvent.click(
            screen.getByRole('button', { name: 'Expand form and context' }),
        );
        expect(container.querySelectorAll('[data-stat-row]').length).toBe(1);

        fireEvent.click(
            screen.getByRole('button', { name: 'Collapse AI panel' }),
        );
        expect(screen.queryByLabelText('AI chat messages')).toBeNull();
        const collapseFormAgain = screen.getByRole('button', {
            name: 'Collapse form and context',
        }) as HTMLButtonElement;
        expect(collapseFormAgain.disabled).toBe(false);
        fireEvent.click(collapseFormAgain);
        expect(container.querySelectorAll('[data-stat-row]').length).toBe(0);
    });

    it('auto-collapses Form & context on chat open, restores on close, and supports suggestion cards, quick chips, and error retry', async () => {
        const sendChatTurn = vi
            .fn()
            .mockImplementationOnce(
                async (
                    _target: unknown,
                    _transcript: ChatTurn[],
                    onDelta: (text: string) => void,
                ) => {
                    onDelta('Outside breaks can reset your focus.');
                    return {
                        status: 'ok',
                        text: 'Outside breaks can reset your focus.',
                    };
                },
            )
            .mockResolvedValueOnce({
                status: 'fallback',
                reason: 'error',
                text: 'fallback',
            })
            .mockImplementationOnce(
                async (
                    _target: unknown,
                    _transcript: ChatTurn[],
                    onDelta: (text: string) => void,
                ) => {
                    onDelta('Dimming lights helps too.');
                    return {
                        status: 'ok',
                        text: 'Dimming lights helps too.',
                    };
                },
            );
        mockServices({ sendChatTurn });
        const { ReflectionOverview } =
            await import('../../../src/pages/ReflectionOverview');
        const { container } = render(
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
        expect(container.querySelectorAll('[data-stat-row]').length).toBe(1);

        // Clicking a suggestion card opens chat, auto-collapses Form & context, and sends a follow-up.
        fireEvent.click(
            screen.getByRole('button', {
                name: new RegExp(fakeSuggestions.suggestions[0]!),
            }),
        );
        expect(container.querySelectorAll('[data-stat-row]').length).toBe(0);
        await waitFor(() =>
            expect(
                screen.getByText('Outside breaks can reset your focus.'),
            ).toBeTruthy(),
        );
        expect(sendChatTurn.mock.calls[0]![1].at(-1)).toEqual({
            role: 'user',
            text: `Can you tell me more about: ${fakeSuggestions.suggestions[0]}`,
        });

        // Closing chat restores Form & context.
        fireEvent.click(screen.getByRole('button', { name: 'Close chat' }));
        expect(container.querySelectorAll('[data-stat-row]').length).toBe(1);

        // Re-opening chat via Chat button preserves the active exchange; New chat restores quick follow-up chips.
        fireEvent.click(screen.getByRole('button', { name: /Chat/i }));
        expect(container.querySelectorAll('[data-stat-row]').length).toBe(0);
        expect(
            screen.getByText('Outside breaks can reset your focus.'),
        ).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Start new chat' }));
        fireEvent.click(
            screen.getByRole('button', { name: 'Help me unwind tonight' }),
        );
        await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        await waitFor(() =>
            expect(screen.getByText('Dimming lights helps too.')).toBeTruthy(),
        );
    });

    it('persists saved reflection chats in sessionStorage, enforces the 15-turn boundary notice, and resets on Start new chat', async () => {
        let replyIndex = 0;
        const sendChatTurn = vi.fn(async () => ({
            status: 'ok' as const,
            text: `Gentle reply ${++replyIndex}.`,
        }));
        mockServices({ sendChatTurn });
        const { ReflectionOverview } =
            await import('../../../src/pages/ReflectionOverview');
        const savedProps = {
            ...(props(true) as Record<string, unknown>),
            preview: false,
        } as never;
        const firstRender = render(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, savedProps),
            ),
        );
        await waitFor(() =>
            expect(
                screen.getByText(fakeSuggestions.suggestions[0]!),
            ).toBeTruthy(),
        );
        fireEvent.click(screen.getByRole('button', { name: /Chat/i }));
        fireEvent.change(screen.getByLabelText('Message the AI'), {
            target: { value: 'First follow-up' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
        await waitFor(() =>
            expect(screen.getByText('Gentle reply 1.')).toBeTruthy(),
        );

        // Unmount and remount to simulate tab reload / navigation back.
        firstRender.unmount();
        const secondRender = render(
            createElement(
                MemoryRouter,
                null,
                createElement(ReflectionOverview, savedProps),
            ),
        );
        await waitFor(() =>
            expect(
                screen.getByText(fakeSuggestions.suggestions[0]!),
            ).toBeTruthy(),
        );
        fireEvent.click(screen.getByRole('button', { name: /Chat/i }));
        expect(screen.getByText('First follow-up')).toBeTruthy();
        expect(screen.getByText('Gentle reply 1.')).toBeTruthy();

        // Send 14 more turns to hit the 15-message boundary.
        for (let turn = 2; turn <= 15; turn++) {
            fireEvent.change(screen.getByLabelText('Message the AI'), {
                target: { value: `Follow-up ${turn}` },
            });
            fireEvent.click(
                screen.getByRole('button', { name: 'Send message' }),
            );
            await waitFor(() =>
                expect(screen.getByText(`Gentle reply ${turn}.`)).toBeTruthy(),
            );
        }
        expect(
            secondRender.container.querySelector('[data-chat-boundary]'),
        ).toBeTruthy();
        expect(
            screen.getByText(/15-message limit to keep check-ins brief/i),
        ).toBeTruthy();
        expect(screen.queryByLabelText('Message the AI')).toBeNull();

        // Clicking Start new chat in the boundary box clears the thread and restores input + quick chips.
        const boundaryReset = secondRender.container.querySelector(
            '[data-chat-boundary] button',
        )!;
        fireEvent.click(boundaryReset);
        expect(screen.getByLabelText('Message the AI')).toBeTruthy();
        expect(screen.getByText('Help me unwind tonight')).toBeTruthy();
        expect(screen.queryByText('First follow-up')).toBeNull();
    });

    it('renders crisis and support fallback replies in dedicated callout cards', async () => {
        const sendChatTurn = vi
            .fn()
            .mockResolvedValueOnce({
                status: 'fallback',
                reason: 'crisis',
                text: "I'm Mimu, and I'm sorry this feels so heavy right now.",
            })
            .mockResolvedValueOnce({
                status: 'fallback',
                reason: 'support',
                text: "I'm Mimu, and I'm glad you shared that.",
            });
        mockServices({ sendChatTurn });
        const { ReflectionOverview } =
            await import('../../../src/pages/ReflectionOverview');
        const { container } = render(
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
        fireEvent.click(screen.getByRole('button', { name: /Chat/i }));

        fireEvent.change(screen.getByLabelText('Message the AI'), {
            target: { value: 'I want to hurt myself' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
        await waitFor(() =>
            expect(
                container.querySelector('[data-support-callout="crisis"]'),
            ).toBeTruthy(),
        );
        expect(screen.getByText('Support resources')).toBeTruthy();
        expect(
            screen.getByText(
                /local emergency services, a local crisis helpline/i,
            ),
        ).toBeTruthy();

        fireEvent.change(screen.getByLabelText('Message the AI'), {
            target: { value: "I've been skipping meals" },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
        await waitFor(() =>
            expect(
                container.querySelector('[data-support-callout="support"]'),
            ).toBeTruthy(),
        );
        expect(screen.getByText('Gentle care')).toBeTruthy();
    });
});
