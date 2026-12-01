// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiTarget } from '../../../../shared/contracts';
import type {
    ApplicationServices,
    ChatReply,
    ChatTurn,
    ReadyResult,
} from '../../../src/integrations/contracts';
import {
    CHAT_CACHE_KEY,
    clearStoredAiChats,
    clearStoredAiSuggestions,
    createChatSession,
    loadStoredAiChats,
    loadStoredAiSuggestions,
    persistStoredAiChats,
    persistStoredAiSuggestions,
    SUGGESTION_CACHE_KEY,
} from '../../../src/lib/chat-session';

type ChatTransport = ApplicationServices['sendChatTurn'];

const record: AiTarget = { kind: 'reflection', id: 'first' };
const opener: ChatTurn[] = [{ role: 'assistant', text: 'Gentle ideas.' }];
function events() {
    return {
        transcript: vi.fn<(turns: ChatTurn[]) => void>(),
        busy: vi.fn(),
        error: vi.fn(),
        restoreDraft: vi.fn(),
    };
}

describe('chat session recovery', () => {
    it.each([false, true])(
        'retries a failed turn after partial output: %s',
        async (partial) => {
            const transport = vi.fn<ChatTransport>();
            transport.mockImplementationOnce(async (_record, _turns, delta) => {
                if (partial) delta('Incomplete reply');
                return { status: 'error', message: 'Connection lost.' };
            });
            transport.mockResolvedValueOnce({
                status: 'ok',
                text: 'A complete reply.',
            });
            const session = createChatSession(transport);
            const state = events();
            await session.send(record, opener, 'How can I rest?', state);
            expect(state.transcript).toHaveBeenLastCalledWith(opener);
            expect(state.restoreDraft).toHaveBeenCalledWith('How can I rest?');
            expect(state.busy).toHaveBeenLastCalledWith(false);

            await session.send(record, opener, 'How can I rest?', state);
            expect(transport.mock.calls[1]![1]).toEqual([
                ...opener,
                { role: 'user', text: 'How can I rest?' },
            ]);
            expect(state.transcript).toHaveBeenLastCalledWith([
                ...opener,
                { role: 'user', text: 'How can I rest?' },
                { role: 'assistant', text: 'A complete reply.' },
            ]);
        },
    );

    it('recovers when session lookup throws before the transport starts', async () => {
        const transport = vi
            .fn<ChatTransport>()
            .mockRejectedValue(new Error('Auth unavailable'));
        const state = events();
        await createChatSession(transport).send(
            record,
            opener,
            'Help me rest',
            state,
        );
        expect(state.transcript).toHaveBeenLastCalledWith(opener);
        expect(state.restoreDraft).toHaveBeenCalledWith('Help me rest');
        expect(state.busy).toHaveBeenLastCalledWith(false);
    });

    it('cancels an old request and ignores its late output during a new conversation', async () => {
        let resolveFirst!: (reply: ChatReply) => void;
        let oldDelta!: (text: string) => void;
        let oldSignal!: AbortSignal;
        const transport = vi.fn<ChatTransport>();
        transport.mockImplementationOnce((_record, _turns, delta, signal) => {
            oldDelta = delta;
            oldSignal = signal!;
            return new Promise((resolve) => {
                resolveFirst = resolve;
            });
        });
        transport.mockResolvedValueOnce({
            status: 'ok',
            text: 'New conversation.',
        });
        const session = createChatSession(transport);
        const oldState = events();
        const pending = session.send(record, opener, 'Old question', oldState);
        session.cancel();
        expect(oldSignal.aborted).toBe(true);
        oldState.transcript.mockClear();
        oldState.busy.mockClear();
        const newState = events();
        await session.send(
            { kind: 'reflection', id: 'second' },
            opener,
            'New question',
            newState,
        );
        oldDelta('Stale reply');
        resolveFirst({ status: 'ok', text: 'Stale reply' });
        await pending;
        expect(oldState.transcript).not.toHaveBeenCalled();
        expect(oldState.busy).not.toHaveBeenCalled();
        expect(oldState.restoreDraft).not.toHaveBeenCalled();
        expect(newState.transcript).toHaveBeenLastCalledWith([
            ...opener,
            { role: 'user', text: 'New question' },
            { role: 'assistant', text: 'New conversation.' },
        ]);
    });

    it('treats error and unavailable fallbacks as retryable failures while keeping crisis and blocked replies in transcript', async () => {
        const transport = vi.fn<ChatTransport>();
        transport.mockResolvedValueOnce({
            status: 'fallback',
            reason: 'error',
            text: 'fallback error text',
        });
        transport.mockResolvedValueOnce({
            status: 'fallback',
            reason: 'unavailable',
            text: 'unavailable text',
        });
        transport.mockResolvedValueOnce({
            status: 'fallback',
            reason: 'crisis',
            text: 'Please reach out to someone you trust.',
        });
        transport.mockResolvedValueOnce({
            status: 'fallback',
            reason: 'support',
            text: 'You deserve kind, real-world support.',
        });
        transport.mockResolvedValueOnce({
            status: 'fallback',
            reason: 'blocked',
            text: 'I stick to gentle everyday habits.',
        });

        const session = createChatSession(transport);
        const state1 = events();
        await session.send(record, opener, 'First try', state1);
        expect(state1.transcript).toHaveBeenLastCalledWith(opener);
        expect(state1.restoreDraft).toHaveBeenCalledWith('First try');
        expect(state1.error).toHaveBeenLastCalledWith(
            expect.stringMatching(/try again/i),
        );

        const state2 = events();
        await session.send(record, opener, 'Second try', state2);
        expect(state2.transcript).toHaveBeenLastCalledWith(opener);
        expect(state2.restoreDraft).toHaveBeenCalledWith('Second try');
        expect(state2.error).toHaveBeenLastCalledWith(
            expect.stringMatching(/unavailable/i),
        );

        const state3 = events();
        await session.send(record, opener, 'Crisis message', state3);
        expect(state3.transcript).toHaveBeenLastCalledWith([
            ...opener,
            { role: 'user', text: 'Crisis message' },
            {
                role: 'assistant',
                text: 'Please reach out to someone you trust.',
                tone: 'crisis',
            },
        ]);
        expect(state3.restoreDraft).not.toHaveBeenCalled();

        const stateSupport = events();
        await session.send(record, opener, 'Support message', stateSupport);
        expect(stateSupport.transcript).toHaveBeenLastCalledWith([
            ...opener,
            { role: 'user', text: 'Support message' },
            {
                role: 'assistant',
                text: 'You deserve kind, real-world support.',
                tone: 'support',
            },
        ]);
        expect(stateSupport.restoreDraft).not.toHaveBeenCalled();

        const state4 = events();
        await session.send(record, opener, 'Blocked message', state4);
        expect(state4.transcript).toHaveBeenLastCalledWith([
            ...opener,
            { role: 'user', text: 'Blocked message' },
            {
                role: 'assistant',
                text: 'I stick to gentle everyday habits.',
            },
        ]);
    });
});

describe('stored AI suggestion cache', () => {
    beforeEach(() => {
        window.sessionStorage.clear();
    });

    it('persists only saved reflection entries, loads valid items, and clears storage', () => {
        const savedResult: ReadyResult = {
            status: 'ok',
            intro: 'Take a slow breath.',
            suggestions: ['Step outside for two minutes.'],
        };
        const previewResult: ReadyResult = {
            status: 'ok',
            intro: 'Preview idea.',
            suggestions: ['Stretch your shoulders.'],
        };
        const map = new Map<string, ReadyResult>([
            ['reflection:ref-1:r1', savedResult],
            ['preview:sess-1:prev-1', previewResult],
        ]);
        persistStoredAiSuggestions(map);

        const loaded = loadStoredAiSuggestions();
        expect([...loaded.keys()]).toEqual(['reflection:ref-1:r1']);
        expect(loaded.get('reflection:ref-1:r1')).toEqual(savedResult);

        clearStoredAiSuggestions();
        expect(window.sessionStorage.getItem(SUGGESTION_CACHE_KEY)).toBeNull();
        expect(loadStoredAiSuggestions().size).toBe(0);
    });

    it('persists only saved reflection chats, excludes crisis turns, caps at 10, and clears with suggestions', () => {
        const turns: ChatTurn[] = [
            { role: 'assistant', text: 'Opening ideas.' },
            { role: 'user', text: 'I want to hurt myself' },
            {
                role: 'assistant',
                text: 'Please reach out to someone you trust.',
                tone: 'crisis',
            },
            { role: 'user', text: 'How can I wind down?' },
            { role: 'assistant', text: 'Try dimming lights before bed.' },
        ];
        const map = new Map<string, ChatTurn[]>([
            ['preview:sess-1:prev-1', turns],
        ]);
        for (let i = 1; i <= 12; i++) {
            map.set(`reflection:ref-${i}:r1`, turns);
        }
        persistStoredAiChats(map);

        const loaded = loadStoredAiChats();
        expect(loaded.size).toBe(10);
        expect(loaded.has('preview:sess-1:prev-1')).toBe(false);
        expect(loaded.has('reflection:ref-1:r1')).toBe(false);
        expect(loaded.has('reflection:ref-2:r1')).toBe(false);
        expect(loaded.get('reflection:ref-12:r1')).toEqual([
            { role: 'assistant', text: 'Opening ideas.' },
            { role: 'user', text: 'How can I wind down?' },
            { role: 'assistant', text: 'Try dimming lights before bed.' },
        ]);
        expect(window.sessionStorage.getItem(CHAT_CACHE_KEY)).not.toContain(
            'hurt myself',
        );

        clearStoredAiSuggestions();
        expect(window.sessionStorage.getItem(CHAT_CACHE_KEY)).toBeNull();
        expect(loadStoredAiChats().size).toBe(0);

        persistStoredAiChats(new Map([['reflection:ref-1:r1', turns]]));
        clearStoredAiChats();
        expect(window.sessionStorage.getItem(CHAT_CACHE_KEY)).toBeNull();
    });
});
