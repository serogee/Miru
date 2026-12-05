import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { PulseOverviewResponseSchema } from '../../shared/pulse.ts';
import {
    buildFallbackPulseOverview,
    buildPulseOverviewPayload,
    buildPulseOverviewPrompt,
    validatePulseOverview,
    type AIProvider,
    type PulseOverviewPayload,
} from '../src/ai.ts';
import { createApp } from '../src/server.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function samplePayload(): PulseOverviewPayload {
    return {
        windowLabel: '7d',
        distinctUsers: 84,
        entries: 162,
        topForms: [
            { code: 'RPCE', name: 'Sunny', sharePct: 18 },
            { code: 'SPCD', name: 'Sleepy', sharePct: 14 },
        ],
        axisSplits: {
            rested: 54,
            positive: 61,
            calm: 49,
            energized: 52,
        },
        peakDay: { heaviest: 'Wednesday', lightest: 'Sunday' },
        topContextLink:
            'People with smooth food and drinks routines leaned calm more often (62% vs 41%).',
        driftHighlight:
            'Among people who started Sleepy & Tense 7 days ago, 44% checked in calmer today.',
    };
}

test('buildPulseOverviewPayload allow-lists aggregate fields and strips unexpected PII', () => {
    const dirty = {
        ...samplePayload(),
        userId: 'user-secret-1',
        email: 'person@example.com',
        note: 'Private journal note',
        normBand: 'severe',
    } as unknown as PulseOverviewPayload;

    const clean = buildPulseOverviewPayload(dirty);
    assert.deepEqual(Object.keys(clean).sort(), [
        'axisSplits',
        'distinctUsers',
        'driftHighlight',
        'entries',
        'peakDay',
        'topContextLink',
        'topForms',
        'windowLabel',
    ]);
    const prompt = buildPulseOverviewPrompt(clean);
    assert.ok(!prompt.user.includes('user-secret-1'));
    assert.ok(!prompt.user.includes('person@example.com'));
    assert.ok(!prompt.user.includes('Private journal note'));
    assert.ok(!prompt.user.includes('severe'));
    assert.ok(prompt.system.includes('under 18'));
});

test('validatePulseOverview rejects clinical or unsafe text and uses deterministic fallback', () => {
    const payload = samplePayload();
    const fallback = buildFallbackPulseOverview(payload);

    const badDiagnosis = validatePulseOverview(
        JSON.stringify({
            headline: 'You have depression this week.',
            summary: 'The clearing looks heavy.',
            highlights: [
                { tag: 'Rest', text: 'Try melatonin 5mg at night.' },
                { tag: 'Food', text: 'Aim for 1200 calories daily.' },
            ],
            gentleLine: 'Take care.',
        }),
        fallback,
    );
    assert.equal(badDiagnosis.status, 'fallback');
    assert.equal(badDiagnosis.headline, fallback.headline);

    const badLink = validatePulseOverview(
        JSON.stringify({
            headline: 'A steady week in the clearing.',
            summary: 'Read more at https://example.com for details.',
            highlights: [
                { tag: 'Rest', text: 'Rest leaned steady.' },
                { tag: 'Calm', text: 'Calm held near half.' },
            ],
            gentleLine: 'Every week shifts gently.',
        }),
        fallback,
    );
    assert.equal(badLink.status, 'fallback');
});

test('GET /api/v1/pulse/overview enforces minorLikely, shares 6h cache with concurrent dedupe, and isolates personalTieIn', async () => {
    let calls = 0;
    let sawMinorLikely: boolean | undefined;
    let currentTime = new Date('2026-12-05T12:00:00Z');

    const provider: AIProvider = async (input) => {
        calls++;
        sawMinorLikely = input.minorLikely;
        await new Promise((r) => setTimeout(r, 20));
        return JSON.stringify({
            headline: 'Sunny and Sleepy led a gentle week in the clearing.',
            summary:
                'Across the past 7 days, just over half leaned rested while calm sat close to the middle.',
            highlights: [
                {
                    tag: 'Weekly drift',
                    text: 'Many people who started sleepy and tense shifted calmer seven days later.',
                },
                {
                    tag: 'Day rhythm',
                    text: 'Midweek felt heavier while weekends felt noticeably lighter.',
                },
            ],
            gentleLine:
                'This is just the weather of the past 7 days, never a label.',
        });
    };

    const app = await createApp({
        root,
        mode: 'demo',
        now: () => currentTime,
        ai: { provider },
        pulse: {
            demoMode: 'true',
            overviewCacheTtlMs: 6 * 60 * 60 * 1000,
        },
    });

    try {
        // 5 concurrent guest requests must share a single LLM call.
        const burst = await Promise.all(
            Array.from({ length: 5 }, () =>
                app.inject({ method: 'GET', url: '/api/v1/pulse/overview' }),
            ),
        );
        assert.equal(calls, 1);
        assert.equal(sawMinorLikely, true);
        for (const res of burst) {
            assert.equal(res.statusCode, 200);
            const body = PulseOverviewResponseSchema.parse(res.json());
            assert.equal(body.status, 'ready');
            assert.equal(body.source, 'ai');
            assert.equal(body.demoData, true);
            assert.equal(body.personalTieIn, null);
        }

        // Signed-in user gets personalTieIn without triggering a second LLM call.
        const login = await app.inject({
            method: 'POST',
            url: '/api/v1/auth/preview',
            payload: { mode: 'returning' },
        });
        const cookie = login.headers['set-cookie'];
        const cookieHeader = Array.isArray(cookie)
            ? cookie[0]!.split(';')[0]!
            : String(cookie).split(';')[0]!;

        const signedRes = await app.inject({
            method: 'GET',
            url: '/api/v1/pulse/overview',
            headers: { cookie: cookieHeader },
        });
        assert.equal(signedRes.statusCode, 200);
        const signedBody = PulseOverviewResponseSchema.parse(signedRes.json());
        assert.equal(calls, 1);
        assert.equal(signedBody.source, 'ai');
        assert.ok(
            signedBody.personalTieIn && signedBody.personalTieIn.length > 0,
            'signed-in user with check-ins should receive personalTieIn',
        );

        // Subsequent guest request still gets null personalTieIn (no leak).
        const guestAfter = await app.inject({
            method: 'GET',
            url: '/api/v1/pulse/overview',
        });
        assert.equal(
            PulseOverviewResponseSchema.parse(guestAfter.json()).personalTieIn,
            null,
        );
        assert.equal(calls, 1);

        // Advance clock past 6h TTL -> cache refreshes.
        currentTime = new Date(currentTime.getTime() + 6 * 60 * 60 * 1000 + 10);
        const refreshed = await app.inject({
            method: 'GET',
            url: '/api/v1/pulse/overview',
        });
        assert.equal(refreshed.statusCode, 200);
        assert.equal(calls, 2);
    } finally {
        await app.close();
    }
});

test('GET /api/v1/pulse/overview skips LLM when insufficient and falls back on provider error', async () => {
    let insufficientCalls = 0;
    const appInsufficient = await createApp({
        root,
        mode: 'demo',
        ai: {
            provider: async () => {
                insufficientCalls++;
                return '{}';
            },
        },
        pulse: { demoMode: 'false', minUsers: 10 },
    });
    try {
        const res = await appInsufficient.inject({
            method: 'GET',
            url: '/api/v1/pulse/overview',
        });
        assert.equal(res.statusCode, 200);
        const body = PulseOverviewResponseSchema.parse(res.json());
        assert.equal(body.status, 'insufficient');
        assert.equal(body.source, null);
        assert.equal(insufficientCalls, 0);
    } finally {
        await appInsufficient.close();
    }

    const appError = await createApp({
        root,
        mode: 'demo',
        ai: {
            provider: async () => {
                throw new Error('Upstream timeout');
            },
        },
        pulse: { demoMode: 'true' },
    });
    try {
        const res = await appError.inject({
            method: 'GET',
            url: '/api/v1/pulse/overview?window=30d',
        });
        assert.equal(res.statusCode, 200);
        const body = PulseOverviewResponseSchema.parse(res.json());
        assert.equal(body.status, 'ready');
        assert.equal(body.source, 'fallback');
        assert.ok(body.headline && body.summary && body.highlights.length >= 2);
        assert.ok(
            !/[—–·]/.test(
                `${body.headline} ${body.summary} ${body.gentleLine}`,
            ),
        );
    } finally {
        await appError.close();
    }
});

test('GET /api/v1/pulse/overview works end-to-end with the default stub AI connector', async () => {
    const app = await createApp({
        root,
        mode: 'demo',
        pulse: { demoMode: 'true' },
    });
    try {
        const res = await app.inject({
            method: 'GET',
            url: '/api/v1/pulse/overview?window=7d',
        });
        assert.equal(res.statusCode, 200);
        const body = PulseOverviewResponseSchema.parse(res.json());
        assert.equal(body.status, 'ready');
        assert.equal(body.source, 'ai');
        assert.ok(body.headline && body.summary && body.highlights.length >= 2);
        assert.ok(body.gentleLine);
    } finally {
        await app.close();
    }
});
