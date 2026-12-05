import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { Reflection, Wallet } from '../../shared/contracts.ts';
import { createApp } from '../src/server.ts';
import {
    listLiveMetFormCodes,
    writeLiveTodayOutfit,
} from '../src/store/supabase.ts';
import type { LiveStore } from '../src/store/types.ts';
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

const VALID_RESULT = {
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
};

test('PUT /api/v1/wardrobe/today updates today without bumping revision and retakes preserve today outfit', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const app = await createApp({
        root: f.root,
        now: () => new Date('2026-11-16T08:00:00Z'),
    });
    t.after(() => app.close());
    const call = await client(app);

    assert.equal(
        (await call('PUT', '/api/v1/wardrobe/today', { outfit: null }))
            .statusCode,
        401,
    );

    await call('POST', '/api/v1/auth/preview', { mode: 'first' });
    await call('GET', '/api/v1/wallet');

    // Before today's check-in exists, Wear today returns 404.
    const missingToday = await call('PUT', '/api/v1/wardrobe/today', {
        outfit: { head: 'acorn-cap' },
    });
    assert.equal(missingToday.statusCode, 404, missingToday.body);

    // Default outfit attaches to unsaved previews for signed-in users.
    const setDefault = await call('PUT', '/api/v1/wardrobe/default', {
        outfit: { neck: 'campfire-scarf' },
    });
    assert.equal(setDefault.statusCode, 200);

    const draft = (await call('POST', '/api/v1/checkins', {})).json();
    const preview = (
        await call('POST', `/api/v1/checkins/${draft.id}/submit`, {
            answers: answersFor(f.release),
            note: '',
            expectedRevision: draft.revision,
            idempotencyKey: 'ootd-submit-1',
        })
    ).json() as { previewId: string; reflection: Reflection };
    assert.deepEqual(preview.reflection.outfit, { neck: 'campfire-scarf' });

    const saved = (
        await call('POST', `/api/v1/checkins/${draft.id}/save`, {
            previewId: preview.previewId,
            idempotencyKey: 'ootd-save-1',
        })
    ).json() as Reflection;
    assert.equal(saved.revision, 1);
    assert.deepEqual(saved.outfit, { neck: 'campfire-scarf' });

    // Unowned item is rejected.
    const unowned = await call('PUT', '/api/v1/wardrobe/today', {
        outfit: { head: 'clover-sprout' },
    });
    assert.equal(unowned.statusCode, 409);

    // Updating today's outfit leaves defaultOutfit and revision untouched.
    const updatedToday = await call('PUT', '/api/v1/wardrobe/today', {
        outfit: { head: 'acorn-cap' },
    });
    assert.equal(updatedToday.statusCode, 200, updatedToday.body);
    const dressed = updatedToday.json() as Reflection;
    assert.deepEqual(dressed.outfit, { head: 'acorn-cap' });
    assert.equal(dressed.revision, 1);
    const walletAfter = (await call('GET', '/api/v1/wallet')).json() as Wallet;
    assert.deepEqual(walletAfter.defaultOutfit, { neck: 'campfire-scarf' });

    // Changing defaultOutfit and retaking today preserves today's outfit snapshot.
    await call('PUT', '/api/v1/wardrobe/default', { outfit: null });
    const retakeDraft = (
        await call('POST', '/api/v1/checkins', { retakeId: saved.id })
    ).json();
    const retakePreview = (
        await call('POST', `/api/v1/checkins/${retakeDraft.id}/submit`, {
            answers: answersFor(f.release),
            note: 'Updated note',
            expectedRevision: retakeDraft.revision,
            idempotencyKey: 'ootd-submit-2',
        })
    ).json() as { previewId: string; reflection: Reflection };
    assert.deepEqual(retakePreview.reflection.outfit, { head: 'acorn-cap' });

    const retaken = (
        await call('POST', `/api/v1/checkins/${retakeDraft.id}/save`, {
            previewId: retakePreview.previewId,
            idempotencyKey: 'ootd-save-2',
        })
    ).json() as Reflection;
    assert.equal(retaken.revision, 2);
    assert.deepEqual(retaken.outfit, { head: 'acorn-cap' });

    // Empty outfit normalizes to null.
    const cleared = (
        await call('PUT', '/api/v1/wardrobe/today', { outfit: {} })
    ).json() as Reflection;
    assert.equal(cleared.outfit, null);
    assert.equal(cleared.revision, 2);

    // GET /api/v1/met-forms returns the distinct resolved form code saved today.
    const met = await call('GET', '/api/v1/met-forms');
    assert.equal(met.statusCode, 200, met.body);
    const metCodes = met.json() as { codes: string[] };
    assert.equal(metCodes.codes.length, 1);
    assert.match(metCodes.codes[0]!, /^[A-Z]{4}$/);
});

test('writeLiveTodayOutfit patches with service key, user_id + entry_date filters, and no revision change', async () => {
    const requests: {
        url: string;
        method?: string;
        auth?: string;
        body?: string;
    }[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (input, init) => {
        const headers = init?.headers as Record<string, string> | undefined;
        requests.push({
            url: String(input),
            method: init?.method,
            auth: headers?.Authorization,
            body: init?.body ? String(init.body) : undefined,
        });
        return new Response(
            JSON.stringify([
                {
                    id: 'ref-1',
                    entry_date: '2026-11-16',
                    revision: 3,
                    created_at: '2026-11-16T00:00:00Z',
                    updated_at: '2026-11-16T01:00:00Z',
                    result: VALID_RESULT,
                    outfit: { head: 'acorn-cap' },
                },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
    }) as typeof fetch;
    try {
        const updated = await writeLiveTodayOutfit(
            'user-42',
            '2026-11-16',
            { head: 'acorn-cap' },
            {
                supabaseUrl: 'https://example.supabase.co',
                supabaseServiceRoleKey: 'service-secret',
            },
        );
        assert.ok(updated);
        assert.equal(updated.revision, 3);
        assert.deepEqual(updated.outfit, { head: 'acorn-cap' });
        assert.equal(requests.length, 1);
        assert.equal(requests[0]!.method, 'PATCH');
        assert.equal(requests[0]!.auth, 'Bearer service-secret');
        assert.match(requests[0]!.url, /\/rest\/v1\/weekly_checkins\?/);
        assert.match(requests[0]!.url, /user_id=eq\.user-42/);
        assert.match(requests[0]!.url, /entry_date=eq\.2026-11-16/);
        const patchBody = JSON.parse(requests[0]!.body!);
        assert.deepEqual(patchBody.outfit, { head: 'acorn-cap' });
        assert.equal('revision' in patchBody, false);
    } finally {
        globalThis.fetch = original;
    }
});

test('GET /api/v1/met-forms rejects anonymous live callers without demo state and listLiveMetFormCodes paginates', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const liveStore: LiveStore = {
        readProfile: async () => null,
        writeProfile: async (_u, _tok, p) => p,
        readSettings: async () => null,
        writeSettings: async (_u, _tok, p) => p,
        listReflections: async () => ({ items: [], nextCursor: null }),
        readReflection: async () => null,
        readStoredReflection: async () => null,
        deleteReflection: async () => false,
        clearUserData: async () => {},
        readCheckin: async () => null,
        findActiveCheckin: async () => null,
        saveCheckinSession: async (_u, _tok, r) => r,
        saveCheckin: async () => {
            throw new Error('unused');
        },
        listMetFormCodes: async () => [],
    };
    const app = await createApp({
        root: f.root,
        mode: 'live',
        liveStore,
        now: () => new Date('2026-11-16T08:00:00Z'),
    });
    t.after(() => app.close());

    const anon = await app.inject({ method: 'GET', url: '/api/v1/met-forms' });
    assert.equal(anon.statusCode, 401);
    assert.equal(anon.headers['set-cookie'], undefined);
    assert.equal(existsSync(join(f.root, '.local/demo-state.json')), false);

    const ranges: string[] = [];
    const urls: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (input, init) => {
        const headers = init?.headers as Record<string, string>;
        urls.push(String(input));
        ranges.push(headers.Range ?? '');
        const rows =
            headers.Range === '0-999'
                ? [
                      ...Array.from({ length: 998 }, () => ({ code: 'RPCE' })),
                      { code: null },
                      { code: 'RPC?' },
                  ]
                : [{ code: 'SPCD' }, { code: '????' }, { code: 'RPCE' }];
        return new Response(JSON.stringify(rows), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
        });
    }) as typeof fetch;
    try {
        const codes = await listLiveMetFormCodes('user-1', 'jwt', {
            supabaseUrl: 'https://example.supabase.co',
            supabaseAnonKey: 'anon-key',
        });
        assert.deepEqual(codes, ['RPCE', 'SPCD']);
        assert.deepEqual(ranges, ['0-999', '1000-1999']);
        assert.match(urls[0]!, /select=code:result->>code/);
    } finally {
        globalThis.fetch = original;
    }
});
