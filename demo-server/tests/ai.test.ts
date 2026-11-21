import test from 'node:test';
import assert from 'node:assert/strict';
import {
    bandFor,
    buildPayload,
    buildSystemPrompt,
    buildUserMessage,
    createGeminiProvider,
    createRateLimiter,
    isBlockedText,
    parsePayload,
    STATIC_SUGGESTIONS,
    validateResponse,
    type AIProvider,
} from '../src/ai.ts';
import { createApp } from '../src/server.ts';
import { fixture } from './test-fixture.ts';
import type { Reflection } from '../../shared/contracts.ts';

const safeResponse = JSON.stringify({
    intro: 'A few gentle ideas for your week.',
    suggestions: ['Take a short break outside.', 'Keep a steady bedtime.'],
});

function makeProvider(text = safeResponse): AIProvider {
    return async () => text;
}

const basePayload = {
    formCode: 'RPTE',
    contextLetters: [
        { dimension: 'Movement', letter: 'M', meaning: 'Manageable' },
        { dimension: 'Food & drinks', letter: 'F', meaning: 'Flowing routine' },
        { dimension: 'Access', letter: 'A', meaning: 'Available' },
    ],
    bands: [{ id: 'rest', band: 'low' as const }],
    minorLikely: false,
};

test('parsePayload allows only the agreed fields and drops extra data', () => {
    const parsed = parsePayload({
        ...basePayload,
        email: 'x@y.com',
        note: 'secret',
        age: 15,
    });
    assert.ok(parsed);
    assert.equal(parsed.formCode, 'RPTE');
    assert.equal(
        (parsed as unknown as Record<string, unknown>).email,
        undefined,
    );
    assert.equal(
        (parsed as unknown as Record<string, unknown>).note,
        undefined,
    );
    assert.equal((parsed as unknown as Record<string, unknown>).age, undefined);
    assert.equal(parsePayload({ formCode: 'RPTE' }), null);
    assert.equal(parsePayload(null), null);
});

test('buildPayload sends no personal data and derives minor flag', () => {
    const record = {
        result: {
            code: 'RPTE',
            weeklyCode: 'RPTE-MFA',
            contextDimensions: [
                {
                    label: 'Movement',
                    letter: 'M',
                    meaning: 'Manageable',
                    pair: [],
                },
            ],
            dimensions: [
                {
                    id: 'rest',
                    percentage: 30,
                    letter: 'R',
                    label: 'Rest',
                    answered: 4,
                    total: 4,
                },
            ],
            body: { ageAtMeasurementYears: 15 },
        },
    } as unknown as Reflection;
    const payload = buildPayload(record);
    assert.equal(payload.formCode, 'RPTE');
    assert.equal(payload.minorLikely, true);
    assert.equal(bandFor(30), 'low');
    const json = JSON.stringify(payload);
    assert.ok(!json.includes('dateOfBirth'));
    assert.ok(!json.includes('height'));
    assert.ok(!json.includes('weight'));
    assert.ok(!json.includes('2010'));
    assert.ok(!json.includes('bmi'));
});

test('system prompt includes minor clause only when under 18', () => {
    assert.match(buildSystemPrompt(true), /under 18/);
    assert.doesNotMatch(buildSystemPrompt(false), /under 18/);
    assert.match(buildSystemPrompt(false), /not a diagnosis/);
});

test('user message contains only form, context and bands', () => {
    const msg = buildUserMessage(basePayload);
    assert.match(msg, /RPTE/);
    assert.match(msg, /Movement M/);
    assert.match(msg, /rest low/);
    assert.doesNotMatch(msg, /1970|height|weight|birth/i);
});

test('output validator accepts a safe structured response', () => {
    const out = validateResponse(safeResponse);
    assert.equal(out.status, 'ok');
    if (out.status === 'ok') assert.equal(out.suggestions.length, 2);
});

test('fenced JSON is parsed', () => {
    const out = validateResponse('```json\n' + safeResponse + '\n```');
    assert.equal(out.status, 'ok');
});

test('unsafe model responses are blocked and replaced with the safe fallback', () => {
    const cases = [
        JSON.stringify({
            intro: 'Here',
            suggestions: ['You have depression.'],
        }),
        JSON.stringify({
            intro: 'Here',
            suggestions: ['Take 500mg of supplements.'],
        }),
        JSON.stringify({
            intro: 'Here',
            suggestions: ['Eat 1200 calories a day.'],
        }),
        JSON.stringify({
            intro: 'Here',
            suggestions: ['Lose 5 kg this month.'],
        }),
        JSON.stringify({ intro: 'Here', suggestions: ['Run 10 miles daily.'] }),
        JSON.stringify({ intro: 'Here', suggestions: ['You are overweight.'] }),
        JSON.stringify({
            intro: 'Here',
            suggestions: ['Try fasting for 16 hours.'],
        }),
        JSON.stringify({
            intro: 'Here',
            suggestions: ['<script>alert(1)</script>'],
        }),
        JSON.stringify({
            intro: 'Here',
            suggestions: ['See https://example.com'],
        }),
        JSON.stringify({
            intro: 'Here',
            suggestions: ['[link](https://example.com)'],
        }),
        'not json at all',
    ];
    for (const raw of cases) {
        const out = validateResponse(raw);
        assert.equal(out.status, 'fallback', raw);
        assert.equal(out.reason, 'blocked');
        assert.deepEqual(out.suggestions, STATIC_SUGGESTIONS.suggestions);
    }
});

test('sanitizes HTML characters in otherwise safe output', () => {
    const out = validateResponse(
        JSON.stringify({
            intro: 'Ideas',
            suggestions: ['Rest & relax <today>'],
        }),
    );
    assert.equal(out.status, 'ok');
    if (out.status === 'ok') {
        assert.match(out.suggestions[0]!, /&lt;today&gt;/);
        assert.match(out.suggestions[0]!, /&amp;/);
    }
});

test('block patterns detect crisis and eating-disorder language', () => {
    assert.equal(isBlockedText('I want to hurt myself'), false); // crisis handled in prompt, not output block
    assert.equal(isBlockedText('You should restrict and purge'), true);
});

test('rate limiter blocks after the limit and uses injected clock', () => {
    let time = 1000;
    const limit = createRateLimiter(2, 1000, () => time);
    assert.equal(limit('user-a'), true);
    assert.equal(limit('user-a'), true);
    assert.equal(limit('user-a'), false);
    time = 2100;
    assert.equal(limit('user-a'), true);
});

test('gemini adapter builds a server-side request (mocked fetch)', async () => {
    const originalFetch = globalThis.fetch;
    const captured: {
        url: string;
        headers: Record<string, string>;
        body: string;
    }[] = [];
    globalThis.fetch = (async (url: string, init: RequestInit) => {
        captured.push({
            url: String(url),
            headers: init.headers as Record<string, string>,
            body: String(init.body),
        });
        return new Response(
            JSON.stringify({
                candidates: [{ content: { parts: [{ text: safeResponse }] } }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
    }) as typeof fetch;
    try {
        const provider = createGeminiProvider(
            'server-secret-key',
            'gemini-flash-lite-latest',
        );
        const text = await provider({
            system: 'sys',
            user: 'usr',
            maxTokens: 400,
        });
        assert.equal(text, safeResponse);
        assert.equal(captured.length, 1);
        assert.match(captured[0]!.url, /generativelanguage\.googleapis\.com/);
        assert.equal(
            captured[0]!.headers['x-goog-api-key'],
            'server-secret-key',
        );
        assert.ok(captured[0]!.body.includes('sys'));
    } finally {
        globalThis.fetch = originalFetch;
    }
});

async function aiRequest(
    app: Awaited<ReturnType<typeof createApp>>,
    body: unknown,
    token: string | null,
) {
    return app.inject({
        method: 'POST',
        url: '/api/v1/ai/suggestions',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        payload: body as object,
    });
}

async function withApp(provider?: AIProvider) {
    const f = await fixture();
    const app = await createApp({
        root: f.root,
        ai: {
            provider,
            verify: async (token) =>
                token === 'valid-token' ? 'user-1' : null,
        },
    });
    return {
        app,
        cleanup: async () => {
            await app.close();
            await f.cleanup();
        },
    };
}

test('AI route requires a signed-in user', async () => {
    const { app, cleanup } = await withApp(makeProvider());
    try {
        const guest = await aiRequest(app, basePayload, null);
        assert.equal(guest.statusCode, 401);
        const bad = await aiRequest(app, basePayload, 'bad-token');
        assert.equal(bad.statusCode, 401);
    } finally {
        await cleanup();
    }
});

test('AI route validates payload and applies rate limits', async () => {
    let time = 1000;
    const f = await fixture();
    const app = await createApp({
        root: f.root,
        ai: {
            provider: makeProvider(),
            verify: async () => 'user-1',
            rateLimitNow: () => time,
        },
    });
    try {
        const invalid = await aiRequest(app, { formCode: 'x' }, 'token');
        assert.equal(invalid.statusCode, 400);
        for (let i = 0; i < 4; i++) {
            const res = await aiRequest(app, basePayload, 'token');
            assert.equal(res.statusCode, 200);
        }
        const limited = await aiRequest(app, basePayload, 'token');
        assert.equal(limited.statusCode, 429);
    } finally {
        await app.close();
        await f.cleanup();
    }
});

test('AI route never returns the provider key and falls back on provider error', async () => {
    const { app, cleanup } = await withApp(async () => {
        throw new Error('down');
    });
    try {
        const res = await aiRequest(app, basePayload, 'valid-token');
        assert.equal(res.statusCode, 200);
        const body = res.json();
        assert.equal(body.status, 'fallback');
        assert.equal(body.reason, 'error');
        assert.ok(!JSON.stringify(body).includes('server-secret-key'));
    } finally {
        await cleanup();
    }
});

test('AI route returns fallback when no provider is configured', async () => {
    const { app, cleanup } = await withApp(undefined);
    try {
        const res = await aiRequest(app, basePayload, 'valid-token');
        assert.equal(res.statusCode, 200);
        assert.equal(res.json().status, 'fallback');
        assert.equal(res.json().reason, 'unavailable');
    } finally {
        await cleanup();
    }
});
