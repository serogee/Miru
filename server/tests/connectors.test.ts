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
import { fixture } from './test-fixture.ts';

const ENV_KEYS = [
    'AI_CONNECTOR',
    'AI_API_KEY',
    'AI_MODEL',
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

test('connector registry exposes gemini by default and builds from env', () => {
    assert.ok(connectorIds().includes(DEFAULT_CONNECTOR));
    assert.equal(DEFAULT_CONNECTOR, 'gemini');
    assert.equal(createProviderFromEnv({}), undefined);
    assert.equal(
        typeof createProviderFromEnv({ AI_API_KEY: 'server-key' }),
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
        const suggestions = await app.inject({
            method: 'POST',
            url: '/api/v1/ai/suggestions',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer token',
            },
            payload: context,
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
            },
            payload: { context, turns },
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
            },
            payload: {
                context,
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
