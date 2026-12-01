import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiTarget } from '../../../../../shared/contracts';
import type { ChatTurn } from '../../../../src/integrations/contracts';
import { createHttpServices } from '../../../../src/integrations/connectors/http';

describe('HTTP application services', () => {
    const fetchResponse = vi.fn<typeof fetch>();
    beforeEach(() => {
        vi.stubGlobal('fetch', fetchResponse);
        vi.stubGlobal('window', {
            setTimeout: globalThis.setTimeout,
            clearTimeout: globalThis.clearTimeout,
            location: { origin: 'http://127.0.0.1:5173' },
        });
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        fetchResponse.mockReset();
    });

    it.each([502, 503, 504])(
        'recognizes an empty or non-JSON %i gateway error',
        async (status) => {
            fetchResponse.mockResolvedValue(
                new Response(
                    status === 502 ? '' : '<html>Service unavailable</html>',
                    { status, headers: { 'Content-Type': 'text/plain' } },
                ),
            );
            await expect(
                createHttpServices('/api/v1', async () => null).startCheckin(
                    {},
                ),
            ).rejects.toMatchObject({
                detail: {
                    code: 'UNAVAILABLE',
                    message:
                        'The demo service is unavailable. Make sure it is running, then try again.',
                    retryable: true,
                },
            });
        },
    );

    it('keeps typed application errors and their recovery details', async () => {
        const detail = {
            code: 'CONFLICT',
            message: 'This week is already saved. Choose Update.',
            retryable: false,
        };
        fetchResponse.mockResolvedValue(
            Response.json({ error: detail }, { status: 409 }),
        );
        await expect(
            createHttpServices('/api/v1', async () => null).startCheckin({}),
        ).rejects.toMatchObject({ detail });
    });

    it('does not treat an unrelated malformed response as a missing backend', async () => {
        fetchResponse.mockResolvedValue(
            new Response('Invalid request', { status: 400 }),
        );
        await expect(
            createHttpServices('/api/v1', async () => null).startCheckin({}),
        ).rejects.toMatchObject({ detail: { code: 'UNEXPECTED' } });
    });

    it('attaches Bearer authorization header when an access token is available', async () => {
        fetchResponse.mockResolvedValue(
            Response.json({ forms: [] }, { status: 200 }),
        );
        await createHttpServices('/api/v1', async () => 'live-jwt').getForms();
        const [, init] = fetchResponse.mock.calls[0] as [string, RequestInit];
        expect(init.credentials).toBe('include');
        expect((init.headers as Record<string, string>).Authorization).toBe(
            'Bearer live-jwt',
        );
    });
});

describe('HTTP AI suggestions and chat transport', () => {
    const fetchResponse = vi.fn<typeof fetch>();
    const target: AiTarget = {
        kind: 'preview',
        checkinId: 'session-1',
        previewId: 'preview-1',
    };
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
        vi.stubGlobal('fetch', fetchResponse);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        fetchResponse.mockReset();
    });

    it('sends only the owned target for suggestions and uses cookie or Bearer auth', async () => {
        fetchResponse.mockResolvedValue(
            Response.json(
                { status: 'ok', intro: 'Ideas', suggestions: ['Rest a bit.'] },
                { status: 200 },
            ),
        );
        const api = createHttpServices('/api/v1', async () => 'user-token');
        const result = await api.requestSuggestions(target);
        expect(result.status).toBe('ok');
        const [url, init] = fetchResponse.mock.calls[0] as [
            string,
            RequestInit,
        ];
        expect(url).toBe('/api/v1/ai/suggestions');
        expect(init.credentials).toBe('include');
        expect((init.headers as Record<string, string>).Authorization).toBe(
            'Bearer user-token',
        );
        expect(JSON.parse(String(init.body))).toEqual({ target });
    });

    it('returns sign-in error on 401, rate-limit error on 429, and static fallback on network failure', async () => {
        const api = createHttpServices('/api/v1', async () => null);
        fetchResponse.mockResolvedValueOnce(new Response('', { status: 401 }));
        expect((await api.requestSuggestions(target)).status).toBe('error');

        fetchResponse.mockResolvedValueOnce(new Response('', { status: 429 }));
        const limited = await api.requestSuggestions(target);
        expect(limited).toEqual({
            status: 'error',
            message: 'Too many suggestions. Try again later.',
        });

        fetchResponse.mockRejectedValueOnce(new Error('offline'));
        const fallback = await api.requestSuggestions(target);
        expect(fallback.status).toBe('fallback');
        if (fallback.status === 'fallback')
            expect(fallback.suggestions.length).toBeGreaterThan(0);
    });

    it('streams validated SSE deltas and handles fallback, 429, incomplete stream and cancellation', async () => {
        const api = createHttpServices('/api/v1', async () => 'user-token');
        fetchResponse.mockResolvedValueOnce(
            sse([
                { type: 'delta', text: 'A short ' },
                { type: 'delta', text: 'walk might help.' },
                { type: 'done', status: 'ok' },
            ]),
        );
        const deltas: string[] = [];
        const ok = await api.sendChatTurn(target, transcript, (d) =>
            deltas.push(d),
        );
        expect(ok).toEqual({ status: 'ok', text: 'A short walk might help.' });
        expect(deltas).toEqual(['A short ', 'walk might help.']);

        fetchResponse.mockResolvedValueOnce(
            sse([
                {
                    type: 'delta',
                    text: 'Please reach out to someone you trust.',
                },
                { type: 'done', status: 'fallback', reason: 'crisis' },
            ]),
        );
        expect(await api.sendChatTurn(target, transcript, () => {})).toEqual({
            status: 'fallback',
            reason: 'crisis',
            text: 'Please reach out to someone you trust.',
        });

        fetchResponse.mockResolvedValueOnce(new Response('', { status: 429 }));
        const limited = await api.sendChatTurn(target, transcript, () => {});
        expect(limited.status).toBe('error');

        fetchResponse.mockResolvedValueOnce(
            sse([{ type: 'delta', text: 'partial' }]),
        );
        expect(
            (await api.sendChatTurn(target, transcript, () => {})).status,
        ).toBe('error');

        const controller = new AbortController();
        fetchResponse.mockImplementationOnce(
            (_url: string | URL | Request, init?: RequestInit) => {
                expect(init?.signal).toBe(controller.signal);
                controller.abort();
                return Promise.reject(
                    new DOMException('Aborted', 'AbortError'),
                );
            },
        );
        const aborted = await api.sendChatTurn(
            target,
            transcript,
            () => {},
            controller.signal,
        );
        expect(controller.signal.aborted).toBe(true);
        expect(aborted.status).toBe('error');

        fetchResponse.mockResolvedValueOnce(
            sse([
                { type: 'delta', text: 'You deserve kind support.' },
                { type: 'done', status: 'fallback', reason: 'support' },
            ]),
        );
        const supportReply = await api.sendChatTurn(
            target,
            [
                { role: 'assistant', text: 'Prior crisis', tone: 'crisis' },
                { role: 'user', text: 'Skipping meals' },
            ],
            () => {},
        );
        expect(supportReply).toEqual({
            status: 'fallback',
            reason: 'support',
            text: 'You deserve kind support.',
        });
        const [, lastInit] = fetchResponse.mock.calls.at(-1) as [
            string,
            RequestInit,
        ];
        expect(JSON.parse(String(lastInit.body))).toEqual({
            target,
            turns: [
                { role: 'assistant', text: 'Prior crisis' },
                { role: 'user', text: 'Skipping meals' },
            ],
        });
    });
});
