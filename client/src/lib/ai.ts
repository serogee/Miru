import type { Reflection } from '../../../shared/contracts';
import { supabase } from './supabase';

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

function bandFor(percentage: number | null): 'low' | 'mid' | 'high' | null {
    if (percentage === null) return null;
    if (percentage < 40) return 'low';
    if (percentage >= 60) return 'high';
    return 'mid';
}

/** Build the minimum agreed payload from a result. No personal data included. */
export function buildAiPayload(record: Reflection) {
    const formCode =
        record.result.code || record.result.weeklyCode || 'Partial';
    const years = record.result.body.ageAtMeasurementYears;
    return {
        formCode,
        contextLetters: record.result.contextDimensions
            .slice(0, 3)
            .map((d) => ({
                dimension: d.label,
                letter: d.letter || '?',
                meaning: d.meaning,
            })),
        bands: record.result.dimensions.map((d) => ({
            id: d.id,
            band: bandFor(d.percentage),
        })),
        minorLikely: years === null || years < 18,
        // Form-guide copy, not personal data: lets Mimu speak in the
        // classification's voice. The server maps the code to a persona.
        formName: record.result.name,
        formDescription: record.result.description,
    };
}

export async function requestSuggestions(
    record: Reflection,
): Promise<SuggestionResult> {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { status: 'error', message: 'Please sign in first.' };
    let response: Response;
    try {
        response = await fetch('/api/v1/ai/suggestions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(buildAiPayload(record)),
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
// The transcript lives only in React state. Each turn re-sends the same
// minimum result context, so no new personal data is introduced by chatting.

export type ChatTurn = { role: 'assistant' | 'user'; text: string };
export type ChatReply =
    | { status: 'ok'; text: string }
    | {
          status: 'fallback';
          reason: 'crisis' | 'blocked' | 'unavailable' | 'error';
          text: string;
      }
    | { status: 'error'; message: string };

export function buildChatBody(record: Reflection, transcript: ChatTurn[]) {
    return { context: buildAiPayload(record), turns: transcript };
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
    record: Reflection,
    transcript: ChatTurn[],
    onDelta: (text: string) => void,
    signal?: AbortSignal,
): Promise<ChatReply> {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { status: 'error', message: 'Please sign in first.' };
    let response: Response;
    try {
        response = await fetch('/api/v1/ai/chat', {
            method: 'POST',
            signal,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(buildChatBody(record, transcript)),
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
