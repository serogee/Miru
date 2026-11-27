import { describe, expect, it, vi } from 'vitest';
import type { AiTarget } from '../../../../shared/contracts';
import type {
    ApplicationServices,
    ChatReply,
    ChatTurn,
} from '../../../src/integrations/contracts';
import { createChatSession } from '../../../src/lib/chat-session';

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
});
