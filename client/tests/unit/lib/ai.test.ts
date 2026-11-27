import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Reflection } from '../../../../shared/contracts';
import {
    buildAiPayload,
    buildChatBody,
    requestSuggestions,
    sendChatTurn,
    type ChatTurn,
} from '../../../src/lib/ai';

vi.mock('../../../src/lib/supabase', () => ({
    supabase: { auth: { getSession: vi.fn() } },
}));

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
        weeklyCode: 'RPTE-MFA',
        name: 'Test',
        description: 'Test',
        disclosure: 'Test',
        releaseId: 'test',
        profileRevision: 0,
        versions: {},
        dimensions: [
            {
                id: 'rest',
                label: 'Rest',
                percentage: 30,
                letter: 'R',
                answered: 4,
                total: 4,
            },
        ],
        categories: [],
        contextDimensions: [
            {
                id: 'movement',
                label: 'Movement',
                percentage: 60,
                letter: 'M',
                answered: 4,
                total: 4,
                meaning: 'Manageable',
                pair: [],
            },
        ],
        contextCode: 'MFA',
        body: {
            variant: 'medium',
            source: 'default',
            reason: null,
            bmi: 17.2,
            ageAtMeasurementDays: null,
            ageAtMeasurementMonths: null,
            ageAtMeasurementYears: 15,
            ageMethod: 'date-of-birth',
            referenceId: 'test',
        },
        artwork: { url: '/x.webp', width: 1, height: 1, alt: 'x' },
    },
} as unknown as Reflection;

describe('AI payload', () => {
    it('contains only the agreed minimum fields and no personal data', () => {
        const payload = buildAiPayload(reflection);
        expect(payload.formCode).toBe('RPTE');
        expect(payload.contextLetters).toEqual([
            { dimension: 'Movement', letter: 'M', meaning: 'Manageable' },
        ]);
        expect(payload.bands).toEqual([{ id: 'rest', band: 'low' }]);
        expect(payload.minorLikely).toBe(true);
        expect(payload.formName).toBe('Test');
        expect(payload.formDescription).toBe('Test');
        const json = JSON.stringify(payload);
        for (const forbidden of [
            'dateOfBirth',
            'displayName',
            'email',
            'height',
            'weight',
            'bmi',
            '2010',
            'ageAtMeasurement',
        ])
            expect(json).not.toContain(forbidden);
    });

    it('uses a partial label and minor default when result fields are missing', () => {
        const partial = {
            ...reflection,
            result: {
                ...reflection.result,
                code: null,
                weeklyCode: null,
                contextDimensions: [],
                dimensions: [],
                body: {
                    ...reflection.result.body,
                    ageAtMeasurementYears: null,
                },
            },
        } as unknown as Reflection;
        const payload = buildAiPayload(partial);
        expect(payload.formCode).toBe('Partial');
        expect(payload.contextLetters).toEqual([]);
        expect(payload.bands).toEqual([]);
        expect(payload.minorLikely).toBe(true);
    });
});

describe('requestSuggestions', () => {
    const originalFetch = globalThis.fetch;
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        globalThis.fetch = originalFetch;
    });

    it('returns an error when there is no Supabase session', async () => {
        const { supabase } = await import('../../../src/lib/supabase');
        vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
            data: { session: null },
        } as never);
        const result = await requestSuggestions(reflection);
        expect(result.status).toBe('error');
    });

    it('sends the token and returns the validated response', async () => {
        const { supabase } = await import('../../../src/lib/supabase');
        vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
            data: { session: { access_token: 'user-token' } },
        } as never);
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
        const result = await requestSuggestions(reflection);
        expect(result.status).toBe('ok');
        const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock
            .calls[0] as [string, RequestInit];
        expect(url).toBe('/api/v1/ai/suggestions');
        expect((init.headers as Record<string, string>).Authorization).toBe(
            'Bearer user-token',
        );
    });

    it('returns a static fallback when the network fails', async () => {
        const { supabase } = await import('../../../src/lib/supabase');
        vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
            data: { session: { access_token: 'user-token' } },
        } as never);
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(
            new Error('offline'),
        );
        const result = await requestSuggestions(reflection);
        expect(result.status).toBe('fallback');
        if (result.status === 'fallback')
            expect(result.suggestions.length).toBeGreaterThan(0);
    });

    it('returns a fallback when the provider is unavailable', async () => {
        const { supabase } = await import('../../../src/lib/supabase');
        vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
            data: { session: { access_token: 'user-token' } },
        } as never);
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            new Response(
                JSON.stringify({ status: 'fallback', reason: 'unavailable' }),
                { status: 200 },
            ),
        );
        const result = await requestSuggestions(reflection);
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

    async function signedIn() {
        const { supabase } = await import('../../../src/lib/supabase');
        vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
            data: { session: { access_token: 'user-token' } },
        } as never);
    }

    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        globalThis.fetch = originalFetch;
    });

    it('builds the chat body from the same minimum context and transcript', () => {
        const body = buildChatBody(reflection, transcript);
        expect(body.context).toEqual(buildAiPayload(reflection));
        expect(body.turns).toEqual(transcript);
        const json = JSON.stringify(body);
        for (const forbidden of [
            'dateOfBirth',
            'displayName',
            'email',
            'height',
            'weight',
        ])
            expect(json).not.toContain(forbidden);
    });

    it('streams deltas and resolves with the assembled reply', async () => {
        await signedIn();
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            sse([
                { type: 'delta', text: 'A short ' },
                { type: 'delta', text: 'walk might help.' },
                { type: 'done', status: 'ok' },
            ]),
        );
        const deltas: string[] = [];
        const result = await sendChatTurn(reflection, transcript, (text) =>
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
        expect((init.headers as Record<string, string>).Authorization).toBe(
            'Bearer user-token',
        );
        expect(JSON.parse(String(init.body))).toEqual(
            buildChatBody(reflection, transcript),
        );
    });

    it('returns a fallback reply when the server reports one', async () => {
        await signedIn();
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            sse([
                {
                    type: 'delta',
                    text: 'Please reach out to someone you trust.',
                },
                { type: 'done', status: 'fallback', reason: 'crisis' },
            ]),
        );
        const result = await sendChatTurn(reflection, transcript, () => {});
        expect(result).toEqual({
            status: 'fallback',
            reason: 'crisis',
            text: 'Please reach out to someone you trust.',
        });
    });

    it('reports sign-in, rate limit and network errors', async () => {
        const { supabase } = await import('../../../src/lib/supabase');
        vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
            data: { session: null },
        } as never);
        expect(
            (await sendChatTurn(reflection, transcript, () => {})).status,
        ).toBe('error');

        await signedIn();
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            new Response('', { status: 429 }),
        );
        const limited = await sendChatTurn(reflection, transcript, () => {});
        expect(limited.status).toBe('error');
        if (limited.status === 'error')
            expect(limited.message).toMatch(/too many/i);

        (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(
            new Error('offline'),
        );
        expect(
            (await sendChatTurn(reflection, transcript, () => {})).status,
        ).toBe('error');
    });

    it('treats a stream without a done event as an error', async () => {
        await signedIn();
        (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
            sse([{ type: 'delta', text: 'partial' }]),
        );
        expect(
            (await sendChatTurn(reflection, transcript, () => {})).status,
        ).toBe('error');
    });

    it('passes cancellation through to the chat request', async () => {
        await signedIn();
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
            reflection,
            transcript,
            () => {},
            controller.signal,
        );
        expect(controller.signal.aborted).toBe(true);
        expect(result.status).toBe('error');
    });
});
