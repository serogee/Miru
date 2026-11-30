import type { AiTarget } from '../../../shared/contracts';
import type { ApplicationServices, ChatTurn } from '../integrations/contracts';

type ChatEvents = {
    transcript(turns: ChatTurn[]): void;
    busy(value: boolean): void;
    error(message: string | null): void;
    restoreDraft(message: string): void;
};

/** Keep only complete exchanges and ignore replies after cancellation. */
export function createChatSession(
    transport: ApplicationServices['sendChatTurn'],
) {
    let active: AbortController | null = null;
    return {
        cancel() {
            active?.abort();
            active = null;
        },
        async send(
            target: AiTarget,
            previous: ChatTurn[],
            message: string,
            events: ChatEvents,
        ) {
            if (active) return;
            const controller = new AbortController();
            active = controller;
            const current = () => active === controller;
            const next: ChatTurn[] = [
                ...previous,
                { role: 'user', text: message },
            ];
            events.transcript(next);
            events.busy(true);
            events.error(null);
            function failed(message: string) {
                events.transcript(previous);
                events.restoreDraft(next.at(-1)!.text);
                events.error(message);
            }
            try {
                let text = '';
                const result = await transport(
                    target,
                    next,
                    (delta) => {
                        if (!current()) return;
                        text += delta;
                        events.transcript([
                            ...next,
                            { role: 'assistant', text },
                        ]);
                    },
                    controller.signal,
                );
                if (!current()) return;
                if (result.status === 'error') failed(result.message);
                else if (
                    result.status === 'fallback' &&
                    (result.reason === 'error' ||
                        result.reason === 'unavailable')
                ) {
                    failed(
                        result.reason === 'unavailable'
                            ? 'Mimu chat is temporarily unavailable right now. Please try again in a moment.'
                            : 'Mimu could not finish that reply. Your message is saved below so you can try again.',
                    );
                } else
                    events.transcript([
                        ...next,
                        { role: 'assistant', text: result.text },
                    ]);
            } catch {
                if (current())
                    failed('Connection unavailable. Please try again.');
            } finally {
                if (current()) {
                    active = null;
                    events.busy(false);
                }
            }
        },
    };
}
