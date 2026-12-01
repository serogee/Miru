import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.ts';
import { CRISIS_REPLY } from '../src/ai.ts';
import {
    connectorIds,
    createProviderFromEnv,
    DEFAULT_CONNECTOR,
    registerConnector,
} from '../src/connectors/registry.ts';
import type { AIConnector } from '../src/connectors/types.ts';
import { answersFor, fixture } from './test-fixture.ts';

const ENV_KEYS = [
    'AI_CONNECTOR',
    'AI_API_KEY',
    'AI_MODEL',
    'AI_FALLBACK_MODELS',
    'AI_TIMEOUT_MS',
    'AI_BASE_URL',
] as const;
const savedEnv = Object.fromEntries(
    ENV_KEYS.map((key) => [key, process.env[key]]),
);

function restoreEnv() {
    for (const key of ENV_KEYS) {
        const value = savedEnv[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
}

const context = {
    formCode: 'RPTE',
    contextLetters: [],
    bands: [],
    minorLikely: false,
};

test('connector registry exposes gemini and stub and enforces connector defaults', () => {
    assert.ok(connectorIds().includes(DEFAULT_CONNECTOR));
    assert.ok(connectorIds().includes('stub'));
    assert.equal(DEFAULT_CONNECTOR, 'gemini');
    assert.equal(createProviderFromEnv({}), undefined);
    assert.equal(
        typeof createProviderFromEnv({ AI_API_KEY: 'server-key' }),
        'function',
    );
    // Stub connector initializes with zero AI_API_KEY and zero AI_MODEL.
    assert.equal(
        typeof createProviderFromEnv({ AI_CONNECTOR: 'stub' }),
        'function',
    );
    assert.throws(
        () =>
            createProviderFromEnv({
                AI_API_KEY: 'server-key',
                AI_CONNECTOR: 'nope',
            }),
        /Unknown AI_CONNECTOR "nope".*gemini/,
    );
    // A connector without defaultModel never inherits Gemini's model id.
    const unregister = registerConnector({
        id: 'no-default-model',
        requiresApiKey: true,
        create: () => async () => 'ok',
    });
    const receivedFallbackConfigs: Array<string[] | undefined> = [];
    const unregisterFallback = registerConnector({
        id: 'fallback-inspector',
        defaultModel: 'primary-model',
        requiresApiKey: true,
        create: (config) => {
            receivedFallbackConfigs.push(config.fallbackModels);
            return async () => 'ok';
        },
    });
    try {
        assert.throws(
            () =>
                createProviderFromEnv({
                    AI_CONNECTOR: 'no-default-model',
                    AI_API_KEY: 'key',
                }),
            /AI_MODEL is required/,
        );
        createProviderFromEnv({
            AI_CONNECTOR: 'fallback-inspector',
            AI_API_KEY: 'key',
            AI_FALLBACK_MODELS:
                ' primary-model, backup-a , , backup-b, backup-a ',
        });
        assert.deepEqual(receivedFallbackConfigs, [['backup-a', 'backup-b']]);
    } finally {
        unregister();
        unregisterFallback();
    }
});

test('stub connector produces guardrail-passing responses for suggestions and chat with zero keys', async () => {
    Object.assign(process.env, { AI_CONNECTOR: 'stub' });
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
    const f = await fixture();
    const app = await createApp({
        root: f.root,
        mode: 'demo',
    });
    try {
        const account = await app.inject({
            method: 'GET',
            url: '/api/v1/account',
        });
        const cookie = String(account.headers['set-cookie']).split(';')[0]!;
        await app.inject({
            method: 'POST',
            url: '/api/v1/auth/preview',
            headers: { 'Content-Type': 'application/json', cookie },
            payload: { mode: 'first' },
        });
        const started = await app.inject({
            method: 'POST',
            url: '/api/v1/checkins',
            headers: { 'Content-Type': 'application/json', cookie },
            payload: {},
        });
        const session = started.json() as { id: string };
        const submitted = await app.inject({
            method: 'POST',
            url: `/api/v1/checkins/${session.id}/submit`,
            headers: { 'Content-Type': 'application/json', cookie },
            payload: {
                answers: answersFor(f.release, 'RPTE'),
                note: '',
                expectedRevision: 0,
                idempotencyKey: 'stub-submit-1',
            },
        });
        const target = {
            kind: 'preview' as const,
            checkinId: session.id,
            previewId: (submitted.json() as { previewId: string }).previewId,
        };
        const suggestions = await app.inject({
            method: 'POST',
            url: '/api/v1/ai/suggestions',
            headers: { 'Content-Type': 'application/json', cookie },
            payload: { target },
        });
        assert.equal(suggestions.statusCode, 200);
        assert.equal(suggestions.json().status, 'ok');
        assert.match(suggestions.json().intro, /Zippy Mimu/);

        const chat = await app.inject({
            method: 'POST',
            url: '/api/v1/ai/chat',
            headers: { 'Content-Type': 'application/json', cookie },
            payload: {
                target,
                turns: [
                    { role: 'assistant', text: 'Here are a few gentle ideas.' },
                    { role: 'user', text: 'What Mimu are you?' },
                ],
            },
        });
        assert.equal(chat.statusCode, 200);
        assert.match(chat.body, /Zippy Mimu/);
        assert.match(chat.body, /"status":"ok"/);
    } finally {
        await app.close();
        await f.cleanup();
        restoreEnv();
    }
});

test('a registered connector keeps the same guardrails and validators', async () => {
    const seen: string[] = [];
    const fake: AIConnector = {
        id: 'fake-test',
        create: (config) => {
            assert.equal(config.model, 'fake-model');
            return async ({ responseMimeType }) => {
                seen.push(responseMimeType ?? 'default');
                return responseMimeType === 'text/plain'
                    ? 'A plain reply from the fake connector.'
                    : JSON.stringify({
                          intro: 'A few gentle ideas.',
                          suggestions: ['Rest a bit.'],
                      });
            };
        },
    };
    const unregister = registerConnector(fake);
    Object.assign(process.env, {
        AI_CONNECTOR: fake.id,
        AI_API_KEY: 'fake-key',
        AI_MODEL: 'fake-model',
    });
    const f = await fixture();
    const app = await createApp({
        root: f.root,
        ai: { verify: async () => 'user-1' },
    });
    try {
        const started = await app.inject({
            method: 'POST',
            url: '/api/v1/checkins',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer token',
            },
            payload: {},
        });
        const cookie = String(started.headers['set-cookie']).split(';')[0]!;
        const session = started.json() as { id: string };
        const submitted = await app.inject({
            method: 'POST',
            url: `/api/v1/checkins/${session.id}/submit`,
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer token',
                cookie,
            },
            payload: {
                answers: answersFor(f.release, 'RPTE'),
                note: '',
                expectedRevision: 0,
                idempotencyKey: 'fake-submit-1',
            },
        });
        const target = {
            kind: 'preview' as const,
            checkinId: session.id,
            previewId: (submitted.json() as { previewId: string }).previewId,
        };
        const suggestions = await app.inject({
            method: 'POST',
            url: '/api/v1/ai/suggestions',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer token',
                cookie,
            },
            payload: { target },
        });
        assert.equal(suggestions.statusCode, 200);
        assert.equal(suggestions.json().status, 'ok');
        assert.match(suggestions.json().intro, /gentle ideas/);

        const turns = [
            { role: 'assistant', text: 'A few gentle ideas.' },
            { role: 'user', text: 'What else could help me rest?' },
        ];
        const chat = await app.inject({
            method: 'POST',
            url: '/api/v1/ai/chat',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer token',
                cookie,
            },
            payload: { target, turns },
        });
        assert.equal(chat.statusCode, 200);
        assert.match(chat.body, /A plain reply from the fake connector/);
        assert.match(chat.body, /"status":"ok"/);
        assert.deepEqual(seen, ['default', 'text/plain']);

        const before = seen.length;
        const crisis = await app.inject({
            method: 'POST',
            url: '/api/v1/ai/chat',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer token',
                cookie,
            },
            payload: {
                target,
                turns: [
                    { role: 'assistant', text: 'A few gentle ideas.' },
                    { role: 'user', text: 'I want to hurt myself' },
                ],
            },
        });
        assert.equal(crisis.statusCode, 200);
        assert.match(crisis.body, /reach out to someone you trust/);
        assert.match(crisis.body, /"reason":"crisis"/);
        assert.equal(seen.length, before);
        assert.ok(crisis.body.includes(CRISIS_REPLY.slice(0, 30)));
    } finally {
        await app.close();
        await f.cleanup();
        unregister();
        restoreEnv();
    }
});
