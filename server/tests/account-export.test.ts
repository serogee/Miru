import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { emptyProfile } from '../../shared/contracts.ts';
import { createApp } from '../src/server.ts';
import { listAllLiveStoredReflections } from '../src/store/supabase.ts';
import { defaultPreferences, type LiveStore } from '../src/store/types.ts';
import { answersFor, fixture } from './test-fixture.ts';

async function client(app: FastifyInstance) {
    const account = await app.inject('/api/v1/account');
    let cookie = account.headers['set-cookie']!.toString().split(';')[0];
    return async (
        method: 'GET' | 'POST' | 'PUT' | 'DELETE',
        url: string,
        payload?: object,
    ) => {
        const response = await app.inject({
            method,
            url,
            headers: { cookie },
            ...(payload ? { payload } : {}),
        });
        const next = response.headers['set-cookie'];
        if (next) cookie = next.toString().split(';')[0]!;
        return response;
    };
}

test('GET /api/v1/account/export requires sign-in and exports all demo account records', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const app = await createApp({
        root: f.root,
        now: () => new Date('2026-11-16T08:00:00Z'),
    });
    t.after(() => app.close());
    const call = await client(app);

    assert.equal((await call('GET', '/api/v1/account/export')).statusCode, 401);

    await call('POST', '/api/v1/auth/preview', { mode: 'first' });
    await call('GET', '/api/v1/wallet');
    await call('PUT', '/api/v1/wardrobe/default', {
        outfit: { head: 'acorn-cap' },
    });

    const draft = (await call('POST', '/api/v1/checkins', {})).json();
    const preview = (
        await call('POST', `/api/v1/checkins/${draft.id}/submit`, {
            answers: answersFor(f.release),
            note: 'Quiet morning by the pond',
            expectedRevision: draft.revision,
            idempotencyKey: 'export-submit-1',
        })
    ).json();
    const saved = await call('POST', `/api/v1/checkins/${draft.id}/save`, {
        previewId: preview.previewId,
        idempotencyKey: 'export-save-1',
    });
    assert.equal(saved.statusCode, 200, saved.body);

    const exported = await call('GET', '/api/v1/account/export');
    assert.equal(exported.statusCode, 200, exported.body);
    assert.match(
        String(exported.headers['content-disposition']),
        /attachment; filename="miru-account-export-2026-11-16\.json"/,
    );
    assert.equal(exported.headers['cache-control'], 'no-store');

    const payload = exported.json();
    assert.equal(payload.exportedAt, '2026-11-16T08:00:00.000Z');
    assert.deepEqual(payload.preferences.defaultOutfit, { head: 'acorn-cap' });
    assert.deepEqual(payload.wardrobe.defaultOutfit, { head: 'acorn-cap' });
    assert.ok(payload.wardrobe.owned.includes('acorn-cap'));
    assert.equal(payload.dew.balance, 65);
    assert.ok(payload.dew.ledger.length >= 2);
    assert.ok(payload.badges.length >= 1);

    const savedEntry = payload.reflections.find(
        (entry: { sample: boolean }) => !entry.sample,
    );
    assert.ok(savedEntry, 'expected saved reflection in export');
    assert.equal(savedEntry.note, 'Quiet morning by the pond');
    assert.deepEqual(savedEntry.outfit, { head: 'acorn-cap' });
    assert.equal(typeof savedEntry.shapeCode, 'string');
    assert.ok(
        Array.isArray(savedEntry.answers) && savedEntry.answers.length > 0,
    );
});

test('live GET /api/v1/account/export rejects anonymous calls without demo state and exports live data', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const liveStore: LiveStore = {
        readProfile: async () => ({
            ...emptyProfile,
            dateOfBirth: '1998-04-12',
        }),
        writeProfile: async (_u, _tok, p) => p,
        readSettings: async () => ({
            ...defaultPreferences,
            timeZone: 'Asia/Manila',
        }),
        writeSettings: async (_u, _tok, p) => p,
        listReflections: async () => ({ items: [], nextCursor: null }),
        readReflection: async () => null,
        readStoredReflection: async () => null,
        listAllStoredReflections: async () => [],
        deleteReflection: async () => false,
        clearUserData: async () => {},
        readCheckin: async () => null,
        findActiveCheckin: async () => null,
        saveCheckinSession: async (_u, _tok, r) => r,
        saveCheckin: async () => {
            throw new Error('unused');
        },
        readWallet: async () => ({
            entries: [
                {
                    eventKey: 'starter',
                    amount: 50,
                    createdAt: '2026-11-01T00:00:00.000Z',
                },
            ],
            owned: ['campfire-scarf', 'acorn-cap'],
            defaultOutfit: { neck: 'campfire-scarf' },
        }),
        readBadges: async () => [
            {
                id: 'first-visit',
                earnedOn: '2026-11-02',
                awardedAt: '2026-11-02T01:00:00.000Z',
            },
        ],
    };
    const app = await createApp({
        root: f.root,
        mode: 'live',
        now: () => new Date('2026-11-16T20:00:00Z'),
        ai: {
            verify: async (token) =>
                token === 'good-token' ? 'user-live' : null,
        },
        liveStore,
    });
    t.after(() => app.close());

    const anon = await app.inject({
        method: 'GET',
        url: '/api/v1/account/export',
    });
    assert.equal(anon.statusCode, 401);
    assert.equal(anon.headers['set-cookie'], undefined);
    assert.equal(existsSync(join(f.root, '.local/demo-state.json')), false);

    const authed = await app.inject({
        method: 'GET',
        url: '/api/v1/account/export',
        headers: { authorization: 'Bearer good-token' },
    });
    assert.equal(authed.statusCode, 200, authed.body);
    // 2026-11-16T20:00:00Z is 2026-11-17 in Asia/Manila
    assert.match(
        String(authed.headers['content-disposition']),
        /miru-account-export-2026-11-17\.json/,
    );
    const body = authed.json();
    assert.equal(body.profile.dateOfBirth, '1998-04-12');
    assert.equal(body.dew.balance, 50);
    assert.deepEqual(body.wardrobe.owned, ['acorn-cap', 'campfire-scarf']);
    assert.deepEqual(body.preferences.defaultOutfit, {
        neck: 'campfire-scarf',
    });
    assert.equal(body.badges.length, 1);
});

test('listAllLiveStoredReflections pages beyond 1,000 rows using Range headers', async () => {
    const ranges: string[] = [];
    const original = globalThis.fetch;
    const makeRow = (i: number) => ({
        id: `ref-${i}`,
        entry_date: '2026-11-16',
        revision: 1,
        created_at: '2026-11-16T00:00:00Z',
        updated_at: '2026-11-16T00:00:00Z',
        answers: [],
        note: `note-${i}`,
        outfit: null,
        result: {
            status: 'complete',
            code: 'RPCE',
            name: 'Sunny Mimu',
            description: 'Sunny.',
            dimensions: [],
            categories: [],
            contextDimensions: [],
            contextCode: null,
            weeklyCode: 'RPCE',
            body: {
                variant: 'medium',
                source: 'default',
                reason: 'No measurements recorded.',
                bmi: null,
                ageAtMeasurementDays: null,
                ageAtMeasurementMonths: null,
                ageAtMeasurementYears: null,
                ageMethod: 'date-of-birth',
                referenceId: 'ref',
            },
            releaseId: 'rel',
            versions: {},
            profileRevision: 0,
            disclosure: 'd',
        },
    });
    globalThis.fetch = (async (_input, init) => {
        const headers = init?.headers as Record<string, string>;
        ranges.push(headers.Range ?? '');
        const rows =
            headers.Range === '0-999'
                ? Array.from({ length: 1000 }, (_, i) => makeRow(i))
                : [makeRow(1000)];
        return new Response(JSON.stringify(rows), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
        });
    }) as typeof fetch;
    try {
        const all = await listAllLiveStoredReflections('user-1', 'jwt', {
            supabaseUrl: 'https://example.supabase.co',
            supabaseAnonKey: 'anon-key',
        });
        assert.equal(all.length, 1001);
        assert.deepEqual(ranges, ['0-999', '1000-1999']);
        assert.equal(all[1000]?.note, 'note-1000');
    } finally {
        globalThis.fetch = original;
    }
});
