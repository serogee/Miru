import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiTarget } from '../../../../shared/contracts';
import {
    buildAiTargetBody,
    buildChatBody,
    requestSuggestions,
    sendChatTurn,
    type ChatTurn,
} from '../../../src/lib/ai';

const getLiveAccessToken = vi.fn<() => Promise<string | null>>();
vi.mock('../../../src/lib/auth', () => ({
    getLiveAccessToken: () => getLiveAccessToken(),
}));

const target: AiTarget = {
    kind: 'preview',
    checkinId: 'session-1',
    previewId: 'preview-1',
};

describe('AI target payload', () => {
    it('sends only the owned target identifier and no personal or form-copy fields', () => {
        const body = buildAiTargetBody(target);
        expect(body).toEqual({ target });
        const json = JSON.stringify(body);
        for (const forbidden of [
            'formName',
            'formDescription',
            'minorLikely',
            'dateOfBirth',
            'displayName',
            'email',
            'height',
            'weight',
            'bmi',
        ])
            expect(json).not.toContain(forbidden);
    });
});

describe('requestSuggestions', () => {
    const originalFetch = globalThis.fetch;
    beforeEach(() => {
        getLiveAccessToken.mockReset();
        vi.stubGlobal('fetch', vi.fn());
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        globalThis.fetch = originalFetch;
    });

    it('returns an error when the server rejects unauthenticated callers', async () => {
        getLiveAccessToken.mockResolvedValue(null);
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            new Response('', { status: 401 }),
        );
        const result = await requestSuggestions(target);
        expect(result.status).toBe('error');
        const [, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock
            .calls[0] as [string, RequestInit];
        expect(init.credentials).toBe('include');
        expect(
            (init.headers as Record<string, string>).Authorization,
        ).toBeUndefined();
    });

    it('sends the Bearer token when signed in live and returns the validated response', async () => {
        getLiveAccessToken.mockResolvedValue('user-token');
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            new Response(
                JSON.stringify({
                    status: 'ok',
                    intro: 'Ideas',
                    suggestions: ['Rest a bit.'],
                }),
                { status: 200 },
            ),
        );
        const result = await requestSuggestions(target);
        expect(result.status).toBe('ok');
        const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock
            .calls[0] as [string, RequestInit];
        expect(url).toBe('/api/v1/ai/suggestions');
        expect((init.headers as Record<string, string>).Authorization).toBe(
            'Bearer user-token',
        );
        expect(JSON.parse(String(init.body))).toEqual({ target });
    });

    it('works in demo mode using cookie credentials without a Supabase token', async () => {
        getLiveAccessToken.mockResolvedValue(null);
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            new Response(
                JSON.stringify({
                    status: 'ok',
                    intro: 'Demo ideas',
                    suggestions: ['Rest a bit.'],
                }),
                { status: 200 },
            ),
        );
        const result = await requestSuggestions(target);
        expect(result.status).toBe('ok');
    });

    it('returns a static fallback when the network fails', async () => {
        getLiveAccessToken.mockResolvedValue('user-token');
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(
            new Error('offline'),
        );
        const result = await requestSuggestions(target);
        expect(result.status).toBe('fallback');
        if (result.status === 'fallback')
            expect(result.suggestions.length).toBeGreaterThan(0);
    });

    it('returns a fallback when the provider is unavailable', async () => {
        getLiveAccessToken.mockResolvedValue('user-token');
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            new Response(
                JSON.stringify({ status: 'fallback', reason: 'unavailable' }),
                { status: 200 },
            ),
        );
        const result = await requestSuggestions(target);
        expect(result.status).toBe('fallback');
    });
});

describe('chat transport', () => {
    const originalFetch = globalThis.fetch;
    const transcript: ChatTurn[] = [
        { role: 'assistant', text: 'A few gentle ideas.' },
        { role: 'user', text: 'What else could help me rest?' },
    ];
    const sse = (events: unknown[]) =>
        new Response(
            events
                .map((event) => `data: ${JSON.stringify(event)}\n\n`)
                .join(''),
            { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );

    beforeEach(() => {
        getLiveAccessToken.mockResolvedValue('user-token');
        vi.stubGlobal('fetch', vi.fn());
    });
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        globalThis.fetch = originalFetch;
    });

    it('builds the chat body from only the owned target and transcript', () => {
        const body = buildChatBody(target, transcript);
        expect(body.target).toEqual(target);
        expect(body.turns).toEqual(transcript);
        const json = JSON.stringify(body);
        for (const forbidden of [
            'formName',
            'formDescription',
            'minorLikely',
            'dateOfBirth',
            'displayName',
            'email',
            'height',
            'weight',
        ])
            expect(json).not.toContain(forbidden);
    });

    it('streams deltas and resolves with the assembled reply', async () => {
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            sse([
                { type: 'delta', text: 'A short ' },
                { type: 'delta', text: 'walk might help.' },
                { type: 'done', status: 'ok' },
            ]),
        );
        const deltas: string[] = [];
        const result = await sendChatTurn(target, transcript, (text) =>
            deltas.push(text),
        );
        expect(result).toEqual({
            status: 'ok',
            text: 'A short walk might help.',
        });
        expect(deltas).toEqual(['A short ', 'walk might help.']);
        const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock
            .calls[0] as [string, RequestInit];
        expect(url).toBe('/api/v1/ai/chat');
        expect(init.credentials).toBe('include');
        expect((init.headers as Record<string, string>).Authorization).toBe(
            'Bearer user-token',
        );
        expect(JSON.parse(String(init.body))).toEqual(
            buildChatBody(target, transcript),
        );
    });

    it('returns a fallback reply when the server reports one', async () => {
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            sse([
                {
                    type: 'delta',
                    text: 'Please reach out to someone you trust.',
                },
                { type: 'done', status: 'fallback', reason: 'crisis' },
            ]),
        );
        const result = await sendChatTurn(target, transcript, () => {});
        expect(result).toEqual({
            status: 'fallback',
            reason: 'crisis',
            text: 'Please reach out to someone you trust.',
        });
    });

    it('reports sign-in, rate limit and network errors', async () => {
        getLiveAccessToken.mockResolvedValue(null);
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            new Response('', { status: 401 }),
        );
        expect((await sendChatTurn(target, transcript, () => {})).status).toBe(
            'error',
        );

        getLiveAccessToken.mockResolvedValue('user-token');
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            new Response('', { status: 429 }),
        );
        const limited = await sendChatTurn(target, transcript, () => {});
        expect(limited.status).toBe('error');
        if (limited.status === 'error')
            expect(limited.message).toMatch(/too many/i);

        (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(
            new Error('offline'),
        );
        expect((await sendChatTurn(target, transcript, () => {})).status).toBe(
            'error',
        );
    });

    it('treats a stream without a done event as an error', async () => {
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            sse([{ type: 'delta', text: 'partial' }]),
        );
        expect((await sendChatTurn(target, transcript, () => {})).status).toBe(
            'error',
        );
    });

    it('passes cancellation through to the chat request', async () => {
        const controller = new AbortController();
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementation(
            (_url: string, init: RequestInit) => {
                expect(init.signal).toBe(controller.signal);
                controller.abort();
                return Promise.reject(
                    new DOMException('Aborted', 'AbortError'),
                );
            },
        );
        const result = await sendChatTurn(
            target,
            transcript,
            () => {},
            controller.signal,
        );
        expect(controller.signal.aborted).toBe(true);
        expect(result.status).toBe('error');
    });
});
