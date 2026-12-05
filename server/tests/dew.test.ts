import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { RecapOpenResponse, Wallet } from '../../shared/contracts.ts';
import { checkinAwards } from '../../shared/rewards.ts';
import { createApp } from '../src/server.ts';
import type { LiveStore } from '../src/store/types.ts';
import {
    clearLiveUserData,
    deleteLiveReflection,
    grantLiveDew,
    grantLiveStarter,
    listLiveBadgeDays,
    readLiveWallet,
    unlockLiveItem,
} from '../src/store/supabase.ts';
import { answersFor, fixture, serverRoot } from './test-fixture.ts';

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
        // An expired demo session gets a new cookie, like a browser would.
        const next = response.headers['set-cookie'];
        if (next) cookie = next.toString().split(';')[0]!;
        return response;
    };
}

async function setup(t: test.TestContext) {
    const f = await fixture();
    t.after(f.cleanup);
    let current = new Date('2026-11-16T08:00:00Z');
    const app = await createApp({ root: f.root, now: () => current });
    t.after(() => app.close());
    const call = await client(app);
    let signedIn = false;
    /** Moves the clock, then signs in again because demo sessions expire. */
    const setDay = async (day: string) => {
        current = new Date(`${day}T08:00:00Z`);
        await call('POST', '/api/v1/auth/preview', {
            mode: signedIn ? 'returning' : 'first',
        });
        signedIn = true;
    };
    let key = 0;
    const checkIn = async (retakeId?: string) => {
        const draft = (
            await call('POST', '/api/v1/checkins', retakeId ? { retakeId } : {})
        ).json();
        const preview = (
            await call('POST', `/api/v1/checkins/${draft.id}/submit`, {
                answers: answersFor(f.release),
                note: '',
                expectedRevision: draft.revision,
                idempotencyKey: `dew-submit-${++key}`,
            })
        ).json();
        const saved = await call('POST', `/api/v1/checkins/${draft.id}/save`, {
            previewId: preview.previewId,
            idempotencyKey: `dew-save-${key}`,
        });
        assert.equal(saved.statusCode, 200, saved.body);
        return saved.json() as { id: string; entryDate: string };
    };
    const wallet = async () => {
        const response = await call('GET', '/api/v1/wallet');
        assert.equal(response.statusCode, 200, response.body);
        return response.json() as Wallet;
    };
    return { call, setDay, checkIn, wallet };
}

test('the first wallet read gives the starter gift once', async (t) => {
    const { call, wallet } = await setup(t);
    assert.equal((await call('GET', '/api/v1/wallet')).statusCode, 401);
    await call('POST', '/api/v1/auth/preview', { mode: 'first' });
    const first = await wallet();
    assert.equal(first.balance, 50);
    assert.deepEqual(first.owned, ['acorn-cap', 'campfire-scarf']);
    assert.equal(first.defaultOutfit, null);
    assert.equal((await wallet()).balance, 50);
});

test('a check-in earns Dew once per day and a same-day retake earns nothing', async (t) => {
    const { setDay, checkIn, wallet } = await setup(t);
    await setDay('2026-12-20');
    const saved = await checkIn();
    const afterSave = await wallet();
    assert.equal(afterSave.balance, 65);
    assert.equal(afterSave.entries[0]!.eventKey, `checkin:${saved.entryDate}`);
    await checkIn(saved.id);
    assert.equal((await wallet()).balance, 65);
});

test('the welcome gift needs a gap of more than 7 days', async (t) => {
    const { setDay, checkIn, wallet } = await setup(t);
    await setDay('2026-12-20');
    await checkIn();
    await setDay('2026-12-27');
    await checkIn();
    assert.equal((await wallet()).balance, 50 + 15 + 15);
    await setDay('2027-01-04');
    await checkIn();
    const after = await wallet();
    assert.equal(after.balance, 50 + 15 + 15 + 15 + 20);
    assert.ok(after.entries.some((e) => e.eventKey === 'welcome:2027-01-04'));
    assert.deepEqual(checkinAwards('2026-12-27', '2026-12-20'), [
        { eventKey: 'checkin:2026-12-27', amount: 15 },
    ]);
});

test('unlocking spends Dew once and refuses items you cannot afford yet', async (t) => {
    const { call, wallet } = await setup(t);
    await call('POST', '/api/v1/auth/preview', { mode: 'first' });
    await wallet();
    const missing = await call('POST', '/api/v1/wardrobe/unlock', {
        itemId: 'no-such-hat',
    });
    assert.equal(missing.statusCode, 404);
    const crown = await call('POST', '/api/v1/wardrobe/unlock', {
        itemId: 'flower-crown',
    });
    assert.equal(crown.statusCode, 200);
    assert.equal((crown.json() as Wallet).balance, 15);
    const again = await call('POST', '/api/v1/wardrobe/unlock', {
        itemId: 'flower-crown',
    });
    assert.equal((again.json() as Wallet).balance, 15);
    const hood = await call('POST', '/api/v1/wardrobe/unlock', {
        itemId: 'leaf-hood',
    });
    assert.equal(hood.statusCode, 409);
    assert.match(hood.json().error.message, /25 more Dew/);
    const owned = (await wallet()).owned;
    assert.ok(owned.includes('flower-crown'));
    assert.ok(!owned.includes('leaf-hood'));
});

test('the default outfit only uses owned items in their own slots', async (t) => {
    const { call } = await setup(t);
    await call('POST', '/api/v1/auth/preview', { mode: 'first' });
    const unowned = await call('PUT', '/api/v1/wardrobe/default', {
        outfit: { head: 'leaf-hood' },
    });
    assert.equal(unowned.statusCode, 409);
    const wrongSlot = await call('PUT', '/api/v1/wardrobe/default', {
        outfit: { face: 'acorn-cap' },
    });
    assert.equal(wrongSlot.statusCode, 400);
    const worn = await call('PUT', '/api/v1/wardrobe/default', {
        outfit: { head: 'acorn-cap', neck: 'campfire-scarf' },
    });
    assert.deepEqual((worn.json() as Wallet).defaultOutfit, {
        head: 'acorn-cap',
        neck: 'campfire-scarf',
    });
    const classic = await call('PUT', '/api/v1/wardrobe/default', {
        outfit: null,
    });
    assert.equal((classic.json() as Wallet).defaultOutfit, null);
});

test('clearing data also clears Dew and items', async (t) => {
    const { call, setDay, checkIn, wallet } = await setup(t);
    await setDay('2026-12-20');
    await checkIn();
    assert.equal((await wallet()).balance, 65);
    await call('POST', '/api/v1/account/clear', { confirm: 'clear-demo-data' });
    assert.equal((await call('GET', '/api/v1/wallet')).statusCode, 401);
});

test('live Dew grants skip duplicate keys and unlocks map a short balance', async () => {
    const requests: { url: string; init: RequestInit }[] = [];
    const original = globalThis.fetch;
    let unlockStatus = 400;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
        requests.push({ url, init });
        if (url.includes('/rpc/miru_unlock_item'))
            return new Response(
                JSON.stringify({ message: 'insufficient_dew' }),
                { status: unlockStatus },
            );
        return new Response(null, { status: 201 });
    }) as typeof fetch;
    const config = {
        supabaseUrl: 'https://example.supabase.co',
        supabaseServiceRoleKey: 'sb_secret_test',
    };
    try {
        await grantLiveDew(
            'user-1',
            [{ eventKey: 'checkin:2026-12-20', amount: 15 }],
            ['acorn-cap'],
            config,
        );
        assert.equal(requests.length, 2);
        assert.match(
            requests[0]!.url,
            /dew_ledger\?on_conflict=user_id,event_key/,
        );
        assert.match(
            String(
                (requests[0]!.init.headers as Record<string, string>).Prefer,
            ),
            /resolution=ignore-duplicates/,
        );
        assert.deepEqual(JSON.parse(String(requests[0]!.init.body)), [
            { user_id: 'user-1', event_key: 'checkin:2026-12-20', amount: 15 },
        ]);
        assert.match(
            requests[1]!.url,
            /wardrobe_items\?on_conflict=user_id,item_id/,
        );
        await assert.rejects(
            unlockLiveItem('user-1', 'leaf-hood', 40, config),
            (error: { code?: string }) => error.code === 'CONFLICT',
        );
        unlockStatus = 200;
        await unlockLiveItem('user-1', 'leaf-hood', 40, config);
    } finally {
        globalThis.fetch = original;
    }
});

test('the Dew migration lets users read and delete their rows but never write them', () => {
    const sql = readFileSync(
        join(
            serverRoot,
            '../supabase/migrations/20261206000000_add_dew_and_wardrobe.sql',
        ),
        'utf8',
    );
    assert.match(sql, /unique \(user_id, event_key\)/);
    assert.match(sql, /primary key \(user_id, item_id\)/);
    assert.doesNotMatch(sql, /for (insert|update|all)/);
    assert.match(
        sql,
        /grant execute on function miru_unlock_item[^;]*to service_role/,
    );
    assert.match(sql, /from public, anon, authenticated/);
});

test('a saved check-in keeps the outfit it started with', async (t) => {
    const { call, setDay, checkIn } = await setup(t);
    await setDay('2026-12-20');
    const worn = await call('PUT', '/api/v1/wardrobe/default', {
        outfit: { head: 'acorn-cap' },
    });
    assert.equal(worn.statusCode, 200, worn.body);
    const saved = await checkIn();
    await call('PUT', '/api/v1/wardrobe/default', { outfit: null });
    const read = (await call('GET', `/api/v1/reflections/${saved.id}`)).json();
    assert.deepEqual(read.outfit, { head: 'acorn-cap' });
    await setDay('2026-12-21');
    const classic = await checkIn();
    const next = (
        await call('GET', `/api/v1/reflections/${classic.id}`)
    ).json();
    assert.equal(next.outfit, null);
});

test('opening a finished week recap gives Dew once, blocks overlapping weekStartsOn claims, and needs a check-in', async (t) => {
    const { call, setDay, checkIn, wallet } = await setup(t);
    await setDay('2026-12-20');
    await checkIn();
    const open = (weekStart: string) =>
        call('POST', `/api/v1/recaps/${weekStart}/open`);
    // Weeks start on Monday by default, so Dec 14 to Dec 20 is still going.
    assert.equal((await open('2026-12-14')).statusCode, 409);
    await setDay('2026-12-21');
    const opened = await open('2026-12-14');
    assert.equal(opened.statusCode, 200, opened.body);
    const first = opened.json() as RecapOpenResponse;
    assert.equal(first.awarded, true);
    assert.equal(first.wallet.balance, 50 + 15 + 25);

    const repeat = (await open('2026-12-14')).json() as RecapOpenResponse;
    assert.equal(repeat.awarded, false);
    assert.equal(repeat.wallet.balance, 90);

    // Changing weekStartsOn to Tuesday (2) cannot claim an overlapping recap bonus.
    const account = (await call('GET', '/api/v1/account')).json();
    await call('PUT', '/api/v1/preferences', {
        ...account.preferences,
        weekStartsOn: 2,
    });
    await setDay('2026-12-22');
    const overlapping = await open('2026-12-15');
    assert.equal(overlapping.statusCode, 200, overlapping.body);
    const overlapBody = overlapping.json() as RecapOpenResponse;
    assert.equal(overlapBody.awarded, false);
    assert.equal(overlapBody.wallet.balance, 90);

    await call('PUT', '/api/v1/preferences', {
        ...account.preferences,
        weekStartsOn: 1,
    });
    assert.equal((await open('2026-12-07')).statusCode, 404);
    assert.equal((await open('2026-12-15')).statusCode, 400);
    assert.ok(
        (await wallet()).entries.some((e) => e.eventKey === 'recap:2026-12-14'),
    );
});

test('retaking after deleting an intervening entry does not award welcome-back Dew and empty outfit normalizes to null', async (t) => {
    const { call, setDay, checkIn, wallet } = await setup(t);
    await setDay('2026-12-01');
    await checkIn();
    await setDay('2026-12-05');
    const middle = await checkIn();
    await setDay('2026-12-09');
    const ninth = await checkIn();
    assert.equal((await wallet()).balance, 50 + 15 * 3);

    // Delete Dec 5 so Dec 1 -> Dec 9 looks like an 8-day gap, then retake Dec 9.
    const removed = await call('DELETE', `/api/v1/reflections/${middle.id}`, {
        expectedRevision: 1,
    });
    assert.equal(removed.statusCode, 200, removed.body);
    await checkIn(ninth.id);
    const after = await wallet();
    assert.equal(after.balance, 50 + 15 * 3);
    assert.equal(
        after.entries.some((e) => e.eventKey === 'welcome:2026-12-09'),
        false,
    );

    const emptyOutfit = await call('PUT', '/api/v1/wardrobe/default', {
        outfit: {},
    });
    assert.equal(emptyOutfit.statusCode, 200);
    assert.equal((emptyOutfit.json() as Wallet).defaultOutfit, null);

    // Per-reflection JSON and text exports include shapeCode and outfit.
    await call('PUT', '/api/v1/wardrobe/default', {
        outfit: { head: 'acorn-cap' },
    });
    await setDay('2026-12-10');
    const dressed = await checkIn();
    const jsonExport = await call(
        'POST',
        `/api/v1/reflections/${dressed.id}/export`,
        { answers: false, result: true, format: 'json' },
    );
    assert.equal(jsonExport.statusCode, 200);
    const exportedJson = jsonExport.json();
    assert.equal(typeof exportedJson.result.shapeCode, 'string');
    assert.deepEqual(exportedJson.outfit, { head: 'acorn-cap' });

    const textExport = await call(
        'POST',
        `/api/v1/reflections/${dressed.id}/export`,
        { answers: false, result: true, format: 'text' },
    );
    assert.equal(textExport.statusCode, 200);
    assert.match(textExport.body, /Outfit: head=acorn-cap/);
});

test('readLiveWallet and listLiveBadgeDays paginate beyond 1,000 rows with stable ordering and deleteLiveReflection checks revision', async () => {
    const requests: { url: string; range?: string; method?: string }[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (input, init) => {
        const url = String(input);
        const headers = init?.headers as Record<string, string> | undefined;
        const range = headers?.Range;
        requests.push({ url, range, method: init?.method ?? 'GET' });
        if (url.includes('/rest/v1/dew_ledger?')) {
            const page =
                range === '0-999'
                    ? Array.from({ length: 1000 }, (_, i) => ({
                          event_key: `e-${i}`,
                          amount: 1,
                          created_at: '2026-12-01T00:00:00Z',
                      }))
                    : [
                          {
                              event_key: 'e-1000',
                              amount: 5,
                              created_at: '2026-12-02T00:00:00Z',
                          },
                      ];
            return new Response(JSON.stringify(page), { status: 200 });
        }
        if (url.includes('/rest/v1/wardrobe_items?')) {
            assert.ok(url.includes('order=item_id.asc'), url);
            return new Response(JSON.stringify([{ item_id: 'acorn-cap' }]), {
                status: 200,
            });
        }
        if (url.includes('/rest/v1/user_settings?')) {
            return new Response(JSON.stringify([{ default_outfit: null }]), {
                status: 200,
            });
        }
        if (
            url.includes('/rest/v1/weekly_checkins?') &&
            init?.method === 'DELETE'
        ) {
            return new Response(JSON.stringify([]), { status: 200 });
        }
        if (
            url.includes('/rest/v1/weekly_checkins?') &&
            url.includes('select=entry_date,note')
        ) {
            const page =
                range === '0-999'
                    ? Array.from({ length: 1000 }, (_, i) => ({
                          entry_date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`,
                          note: '',
                      }))
                    : [{ entry_date: '2026-12-10', note: 'hello' }];
            return new Response(JSON.stringify(page), { status: 200 });
        }
        if (url.includes('/rest/v1/weekly_checkins?')) {
            return new Response(
                JSON.stringify([
                    {
                        id: 'r-1',
                        entry_date: '2026-12-10',
                        revision: 2,
                        created_at: '2026-12-10T00:00:00Z',
                        updated_at: '2026-12-10T00:00:00Z',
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
                                ageAtMeasurementYears: null,
                                ageMethod: 'date-of-birth',
                                referenceId: 'ref',
                            },
                            releaseId: 'rel',
                            versions: {},
                            profileRevision: 0,
                            disclosure: 'd',
                        },
                        outfit: null,
                    },
                ]),
                { status: 200 },
            );
        }
        return new Response(JSON.stringify([]), { status: 200 });
    }) as typeof fetch;
    try {
        const config = {
            supabaseUrl: 'https://example.supabase.co',
            supabaseAnonKey: 'anon-key',
        };
        const wallet = await readLiveWallet('u-1', 'jwt', config);
        assert.equal(wallet.entries.length, 1001);
        assert.deepEqual(wallet.owned, ['acorn-cap']);

        const days = await listLiveBadgeDays('u-1', 'jwt', config);
        assert.equal(days.length, 1001);
        assert.equal(days.at(-1)?.hasNote, true);

        await assert.rejects(
            deleteLiveReflection('r-1', 'u-1', 'jwt', config, 1),
            (error: { code?: string }) => error.code === 'CONFLICT',
        );
        const deleteReq = requests.find((r) => r.method === 'DELETE');
        assert.ok(deleteReq?.url.includes('revision=eq.1'), deleteReq?.url);
    } finally {
        globalThis.fetch = original;
    }
});

test('live anonymous retention routes and PUT /preferences never create demo sessions on disk', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const dataFile = join(f.root, 'live-anon-state.json');
    const app = await createApp({
        root: f.root,
        mode: 'live',
        dataFile,
        liveStore: {} as LiveStore,
        ai: { verify: async () => null },
    });
    t.after(() => app.close());

    const prefs = await app.inject({
        method: 'PUT',
        url: '/api/v1/preferences',
        payload: {
            weekStartsOn: 1,
            reducedMotion: false,
            suggestions: false,
            autoAdvance: false,
        },
    });
    assert.equal(prefs.statusCode, 200, prefs.body);
    assert.equal(prefs.json().autoAdvance, false);
    assert.equal(prefs.headers['set-cookie'], undefined);

    const wallet = await app.inject({ method: 'GET', url: '/api/v1/wallet' });
    assert.equal(wallet.statusCode, 401);
    assert.equal(wallet.headers['set-cookie'], undefined);
    assert.equal(existsSync(dataFile), false);
});

test('clearLiveUserData scopes every DELETE URL to user_id and uses service key for retention tables', async () => {
    const requests: { url: string; method?: string; auth?: string }[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (input, init) => {
        const headers = init?.headers as Record<string, string> | undefined;
        requests.push({
            url: String(input),
            method: init?.method,
            auth: headers?.Authorization,
        });
        return new Response(null, { status: 204 });
    }) as typeof fetch;
    try {
        await clearLiveUserData('user-42', 'user-jwt', {
            supabaseUrl: 'https://example.supabase.co',
            supabaseAnonKey: 'anon-key',
            supabaseServiceRoleKey: 'service-key',
        });
        assert.equal(requests.length, 7);
        for (const req of requests) {
            assert.equal(req.method, 'DELETE');
            assert.ok(
                req.url.includes('?user_id=eq.user-42'),
                `expected user_id filter on ${req.url}`,
            );
        }
        const byTable = new Map(
            requests.map((r) => [
                new URL(r.url).pathname.replace('/rest/v1/', ''),
                r.auth,
            ]),
        );
        for (const table of ['dew_ledger', 'wardrobe_items', 'user_badges']) {
            assert.equal(
                byTable.get(table),
                'Bearer service-key',
                `${table} must delete via service key`,
            );
        }
        for (const table of [
            'checkin_sessions',
            'weekly_checkins',
            'profiles',
            'user_settings',
        ]) {
            assert.equal(
                byTable.get(table),
                'Bearer user-jwt',
                `${table} must delete via caller JWT`,
            );
        }
    } finally {
        globalThis.fetch = original;
    }
});

test('grantLiveStarter invokes miru_grant_starter with service key and migration drops retention delete policies', async () => {
    const requests: { url: string; body?: string; auth?: string }[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (input, init) => {
        const headers = init?.headers as Record<string, string> | undefined;
        requests.push({
            url: String(input),
            body: init?.body ? String(init.body) : undefined,
            auth: headers?.Authorization,
        });
        return new Response(null, { status: 204 });
    }) as typeof fetch;
    try {
        await grantLiveStarter('user-1', 50, ['acorn-cap', 'campfire-scarf'], {
            supabaseUrl: 'https://example.supabase.co',
            supabaseServiceRoleKey: 'service-key',
        });
        assert.equal(requests.length, 1);
        assert.match(requests[0]!.url, /\/rest\/v1\/rpc\/miru_grant_starter$/);
        assert.equal(requests[0]!.auth, 'Bearer service-key');
        assert.deepEqual(JSON.parse(requests[0]!.body!), {
            p_user_id: 'user-1',
            p_amount: 50,
            p_items: ['acorn-cap', 'campfire-scarf'],
        });
    } finally {
        globalThis.fetch = original;
    }

    const migrationSql = readFileSync(
        join(
            serverRoot,
            '../supabase/migrations/20261209000000_restrict_retention_deletes.sql',
        ),
        'utf8',
    );
    assert.match(
        migrationSql,
        /drop policy if exists "own dew delete" on dew_ledger/i,
    );
    assert.match(
        migrationSql,
        /drop policy if exists "own wardrobe delete" on wardrobe_items/i,
    );
    assert.match(
        migrationSql,
        /drop policy if exists "own badges delete" on user_badges/i,
    );
    assert.match(
        migrationSql,
        /on conflict \(user_id, event_key\) do nothing/i,
    );
    assert.match(migrationSql, /on conflict \(user_id, item_id\) do nothing/i);
    assert.match(
        migrationSql,
        /grant execute on function miru_grant_starter[^;]*to service_role/i,
    );
    assert.match(migrationSql, /from public, anon, authenticated/i);

    const schemaSql = readFileSync(
        join(serverRoot, '../supabase/schema.sql'),
        'utf8',
    );
    for (const expected of [
        'default_outfit jsonb',
        'outfit jsonb',
        'create table dew_ledger',
        'create table wardrobe_items',
        'create table user_badges',
        'function miru_unlock_item',
        'function miru_grant_starter',
    ]) {
        assert.ok(
            schemaSql.includes(expected),
            `schema.sql missing ${expected}`,
        );
    }
    assert.doesNotMatch(
        schemaSql,
        /create policy "own (dew|wardrobe|badges) delete"/i,
    );
});
