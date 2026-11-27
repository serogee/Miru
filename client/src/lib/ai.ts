import type { AiTarget } from '../../../shared/contracts';
import { getLiveAccessToken } from './auth';

export type Suggestions = {
    intro: string;
    suggestions: string[];
};

export type SuggestionResult =
    | ({ status: 'ok' } & Suggestions)
    | ({
          status: 'fallback';
          reason: 'unavailable' | 'blocked' | 'error';
      } & Suggestions)
    | { status: 'error'; message: string };

export type ReadyResult = Exclude<SuggestionResult, { status: 'error' }>;

export const REPORTED_MESSAGE = 'Thanks for letting us know.';

/** Build the minimal owned-target payload; the server resolves all result context. */
export function buildAiTargetBody(target: AiTarget) {
    return { target };
}

export async function requestSuggestions(
    target: AiTarget,
): Promise<SuggestionResult> {
    const token = await getLiveAccessToken();
    let response: Response;
    try {
        response = await fetch('/api/v1/ai/suggestions', {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(buildAiTargetBody(target)),
        });
    } catch {
        return {
            status: 'fallback',
            reason: 'unavailable',
            intro: 'Here are a few gentle ideas for your week.',
            suggestions: [
                'Try a short, steady wind-down before bed.',
                'Step outside for a few minutes if you can.',
                'Keep meals and drinks at regular times.',
                'Reach out to someone you trust if the week feels heavy.',
            ],
        };
    }
    if (!response.ok) {
        if (response.status === 401)
            return { status: 'error', message: 'Please sign in first.' };
        return {
            status: 'fallback',
            reason: 'error',
            intro: 'Here are a few gentle ideas for your week.',
            suggestions: [
                'Try a short, steady wind-down before bed.',
                'Step outside for a few minutes if you can.',
                'Keep meals and drinks at regular times.',
                'Reach out to someone you trust if the week feels heavy.',
            ],
        };
    }
    const value = (await response.json()) as SuggestionResult;
    return value;
}

// ---- Multi-turn chat -----------------------------------------------------
// The transcript lives only in React state. Each turn sends only the owned
// target identifier plus the transcript; the server resolves trusted context.

export type ChatTurn = { role: 'assistant' | 'user'; text: string };
export type ChatReply =
    | { status: 'ok'; text: string }
    | {
          status: 'fallback';
          reason: 'crisis' | 'blocked' | 'unavailable' | 'error';
          text: string;
      }
    | { status: 'error'; message: string };

export function buildChatBody(target: AiTarget, transcript: ChatTurn[]) {
    return { target, turns: transcript };
}

type StreamEvent = {
    type?: string;
    text?: string;
    status?: string;
    reason?: ChatReply extends { status: 'fallback'; reason: infer R }
        ? R
        : never;
};

/** POST one turn and assemble the validated SSE reply, exposing deltas live. */
export async function sendChatTurn(
    target: AiTarget,
    transcript: ChatTurn[],
    onDelta: (text: string) => void,
    signal?: AbortSignal,
): Promise<ChatReply> {
    const token = await getLiveAccessToken();
    let response: Response;
    try {
        response = await fetch('/api/v1/ai/chat', {
            method: 'POST',
            credentials: 'include',
            signal,
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(buildChatBody(target, transcript)),
        });
    } catch {
        return {
            status: 'error',
            message: 'Connection unavailable. Please try again.',
        };
    }
    if (response.status === 401)
        return { status: 'error', message: 'Please sign in first.' };
    if (response.status === 429)
        return {
            status: 'error',
            message: 'Too many messages. Try again later.',
        };
    if (!response.ok || !response.body)
        return {
            status: 'error',
            message: 'Something went wrong. Please try again.',
        };

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let text = '';
    let done: { status: string; reason?: StreamEvent['reason'] } | null = null;
    try {
        for (;;) {
            const { done: end, value } = await reader.read();
            if (end) break;
            buffer += decoder
                .decode(value, { stream: true })
                .replace(/\r\n/g, '\n');
            let boundary: number;
            while ((boundary = buffer.indexOf('\n\n')) >= 0) {
                const frame = buffer.slice(0, boundary);
                buffer = buffer.slice(boundary + 2);
                const line = frame
                    .split('\n')
                    .find((entry) => entry.startsWith('data:'));
                if (!line) continue;
                let event: StreamEvent;
                try {
                    event = JSON.parse(line.slice(5).trim()) as StreamEvent;
                } catch {
                    continue;
                }
                if (event.type === 'delta' && typeof event.text === 'string') {
                    text += event.text;
                    onDelta(event.text);
                } else if (event.type === 'done' && event.status) {
                    done = { status: event.status, reason: event.reason };
                }
            }
        }
    } catch {
        return {
            status: 'error',
            message: 'Connection lost. Please try again.',
        };
    } finally {
        reader.releaseLock();
    }
    if (!done)
        return {
            status: 'error',
            message: 'Something went wrong. Please try again.',
        };
    if (done.status === 'fallback')
        return {
            status: 'fallback',
            reason: done.reason ?? 'unavailable',
            text,
        };
    return { status: 'ok', text };
}
