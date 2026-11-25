import type { Reflection } from '../../../shared/contracts';
import { sendChatTurn, type ChatTurn } from './ai';

type ChatEvents = {
    transcript(turns: ChatTurn[]): void;
    busy(value: boolean): void;
    error(message: string | null): void;
    restoreDraft(message: string): void;
};

/** Keep only complete exchanges and ignore replies after cancellation. */
export function createChatSession(transport = sendChatTurn) {
    let active: AbortController | null = null;
    return {
        cancel() {
            active?.abort();
            active = null;
        },
        async send(
            record: Reflection,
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
                    record,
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
                else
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
