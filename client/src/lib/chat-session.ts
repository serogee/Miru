import type { AiTarget } from '../../../shared/contracts';
import type {
    ApplicationServices,
    ChatTurn,
    ReadyResult,
} from '../integrations/contracts';

export const SUGGESTION_CACHE_KEY = 'miru:ai-suggestions:v1';
export const CHAT_CACHE_KEY = 'miru:ai-chat:v1';
const MAX_STORED_CHATS = 10;

function isValidStoredTurn(value: unknown): value is ChatTurn {
    if (!value || typeof value !== 'object') return false;
    const turn = value as Record<string, unknown>;
    if (turn.role !== 'assistant' && turn.role !== 'user') return false;
    if (typeof turn.text !== 'string' || !turn.text.trim()) return false;
    if (
        turn.tone !== undefined &&
        turn.tone !== 'crisis' &&
        turn.tone !== 'support'
    )
        return false;
    return true;
}

/** Exclude crisis exchanges before writing to browser sessionStorage on shared devices. */
function sanitizeTurnsForStorage(turns: ChatTurn[]): ChatTurn[] {
    if (turns.length < 3 || turns[0]?.role !== 'assistant') return [];
    const safe: ChatTurn[] = [turns[0]];
    for (let index = 1; index + 1 < turns.length; index += 2) {
        const userTurn = turns[index];
        const assistantTurn = turns[index + 1];
        if (userTurn?.role !== 'user' || assistantTurn?.role !== 'assistant')
            break;
        if (assistantTurn.tone === 'crisis') continue;
        safe.push(userTurn, assistantTurn);
    }
    return safe.length >= 3 ? safe : [];
}

export function loadStoredAiChats(): Map<string, ChatTurn[]> {
    const map = new Map<string, ChatTurn[]>();
    try {
        if (typeof window === 'undefined') return map;
        const raw = window.sessionStorage.getItem(CHAT_CACHE_KEY);
        if (!raw) return map;
        const parsed = JSON.parse(raw) as unknown;
        if (!Array.isArray(parsed)) return map;
        for (const entry of parsed) {
            if (!Array.isArray(entry) || entry.length !== 2) continue;
            const [key, turns] = entry;
            if (
                typeof key !== 'string' ||
                !key.startsWith('reflection:') ||
                !Array.isArray(turns) ||
                !turns.every(isValidStoredTurn)
            )
                continue;
            const safe = sanitizeTurnsForStorage(turns);
            if (safe.length >= 3) map.set(key, safe);
        }
    } catch {
        // Ignore storage restrictions or malformed cache entries.
    }
    return map;
}

export function persistStoredAiChats(map: Map<string, ChatTurn[]>) {
    try {
        if (typeof window === 'undefined') return;
        const persisted: Array<[string, ChatTurn[]]> = [];
        for (const [key, turns] of map.entries()) {
            if (!key.startsWith('reflection:')) continue;
            const safe = sanitizeTurnsForStorage(turns);
            if (safe.length >= 3) persisted.push([key, safe]);
        }
        const bounded = persisted.slice(-MAX_STORED_CHATS);
        if (!bounded.length) {
            window.sessionStorage.removeItem(CHAT_CACHE_KEY);
            return;
        }
        window.sessionStorage.setItem(CHAT_CACHE_KEY, JSON.stringify(bounded));
    } catch {
        // Ignore storage quota / privacy mode errors.
    }
}

export function clearStoredAiChats() {
    try {
        if (typeof window === 'undefined') return;
        window.sessionStorage.removeItem(CHAT_CACHE_KEY);
    } catch {
        // Ignore storage restrictions.
    }
}

export function loadStoredAiSuggestions(): Map<string, ReadyResult> {
    const map = new Map<string, ReadyResult>();
    try {
        if (typeof window === 'undefined') return map;
        const raw = window.sessionStorage.getItem(SUGGESTION_CACHE_KEY);
        if (!raw) return map;
        const parsed = JSON.parse(raw) as unknown;
        if (!Array.isArray(parsed)) return map;
        for (const entry of parsed) {
            if (!Array.isArray(entry) || entry.length !== 2) continue;
            const [key, value] = entry;
            if (
                typeof key === 'string' &&
                key.startsWith('reflection:') &&
                value &&
                typeof value === 'object' &&
                value.status === 'ok' &&
                typeof value.intro === 'string' &&
                Array.isArray(value.suggestions)
            ) {
                map.set(key, value as ReadyResult);
            }
        }
    } catch {
        // Ignore storage restrictions or malformed cache entries.
    }
    return map;
}

export function persistStoredAiSuggestions(map: Map<string, ReadyResult>) {
    try {
        if (typeof window === 'undefined') return;
        const persisted = [...map.entries()].filter(([key]) =>
            key.startsWith('reflection:'),
        );
        if (!persisted.length) return;
        window.sessionStorage.setItem(
            SUGGESTION_CACHE_KEY,
            JSON.stringify(persisted),
        );
    } catch {
        // Ignore storage quota / privacy mode errors.
    }
}

export function clearStoredAiSuggestions() {
    try {
        if (typeof window === 'undefined') return;
        window.sessionStorage.removeItem(SUGGESTION_CACHE_KEY);
    } catch {
        // Ignore storage restrictions.
    }
    clearStoredAiChats();
}

type ChatEvents = {
    transcript(turns: ChatTurn[]): void;
    complete?(turns: ChatTurn[]): void;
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
                } else {
                    const tone =
                        result.status === 'fallback' &&
                        (result.reason === 'crisis' ||
                            result.reason === 'support')
                            ? result.reason
                            : undefined;
                    const completed: ChatTurn[] = [
                        ...next,
                        {
                            role: 'assistant',
                            text: result.text,
                            ...(tone ? { tone } : {}),
                        },
                    ];
                    events.transcript(completed);
                    events.complete?.(completed);
                }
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
