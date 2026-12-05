import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { BadgesResponse, Wallet } from '../../shared/contracts.ts';
import { badgesFor } from '../../shared/badges.ts';
import { createApp } from '../src/server.ts';
import { awardDemoBadges } from '../src/features/badges.ts';
import { newState, type State } from '../src/store/types.ts';
import { grantLiveBadges, listLiveBadgeDays } from '../src/store/supabase.ts';
import { answersFor, fixture, serverRoot } from './test-fixture.ts';

async function client(app: FastifyInstance) {
    const account = await app.inject('/api/v1/account');
    let cookie = account.headers['set-cookie']!.toString().split(';')[0];
    return async (
        method: 'GET' | 'POST' | 'DELETE',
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
    let current = new Date('2026-12-20T08:00:00Z');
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
    const checkIn = async (
        input: { retakeId?: string; note?: string } = {},
    ) => {
        const draft = (
            await call(
                'POST',
                '/api/v1/checkins',
                input.retakeId ? { retakeId: input.retakeId } : {},
            )
        ).json();
        const preview = (
            await call('POST', `/api/v1/checkins/${draft.id}/submit`, {
                answers: answersFor(f.release),
                note: input.note ?? '',
                expectedRevision: draft.revision,
                idempotencyKey: `badge-submit-${++key}`,
            })
        ).json();
        const saved = await call('POST', `/api/v1/checkins/${draft.id}/save`, {
            previewId: preview.previewId,
            idempotencyKey: `badge-save-${key}`,
        });
        assert.equal(saved.statusCode, 200, saved.body);
        return saved.json() as {
            id: string;
            entryDate: string;
            revision: number;
        };
    };
    const badges = async () => {
        const response = await call('GET', '/api/v1/badges');
        assert.equal(response.statusCode, 200, response.body);
        return (response.json() as BadgesResponse).earned;
    };
    return { call, setDay, checkIn, badges };
}

const days = (...dates: string[]) =>
    dates.map((entryDate) => ({ entryDate, hasNote: false }));

test('count badges use distinct days and never need a streak', () => {
    const earned = badgesFor([
        ...days('2026-12-01', '2026-12-01', '2026-12-05'),
        ...days('2026-12-03', '2026-12-04', '2026-12-30'),
        ...days('2027-01-02', '2027-01-03', '2027-01-04'),
    ]);
    assert.deepEqual(
        earned.filter(
            (b) =>
                b.badgeId.startsWith('checkins') ||
                b.badgeId === 'first-checkin',
        ),
        [
            { badgeId: 'first-checkin', earnedOn: '2026-12-01' },
            { badgeId: 'checkins-3', earnedOn: '2026-12-04' },
            { badgeId: 'checkins-7', earnedOn: '2027-01-03' },
        ],
    );
    assert.deepEqual(badgesFor([]), []);
});

test('welcome back needs a gap of more than 7 days and first note needs text', () => {
    const ids = (input: ReturnType<typeof days>) =>
        badgesFor(input).map((badge) => badge.badgeId);
    assert.ok(!ids(days('2026-12-01', '2026-12-08')).includes('welcome-back'));
    assert.deepEqual(
        badgesFor(days('2026-12-01', '2026-12-09')).find(
            (b) => b.badgeId === 'welcome-back',
        ),
        { badgeId: 'welcome-back', earnedOn: '2026-12-09' },
    );
    assert.deepEqual(
        badgesFor([
            { entryDate: '2026-12-02', hasNote: true },
            { entryDate: '2026-12-01', hasNote: false },
        ]).find((b) => b.badgeId === 'first-note'),
        { badgeId: 'first-note', earnedOn: '2026-12-02' },
    );
});

test('past check-ins earn their badges on the first read, with no Dew', () => {
    const state = newState();
    for (let day = 1; day <= 8; day++) {
        const entryDate = `2026-11-${String(day).padStart(2, '0')}`;
        state.reflections[entryDate] = {
            ownerId: 'owner',
            note: '',
            summary: { entryDate, sample: false },
        } as unknown as State['reflections'][string];
    }
    state.reflections.sample = {
        ownerId: 'owner',
        note: 'sample note',
        summary: { entryDate: '2026-11-20', sample: true },
    } as unknown as State['reflections'][string];
    awardDemoBadges(state, 'owner', '2026-12-20T08:00:00.000Z');
    assert.deepEqual(state.badges.owner, {
        'first-checkin': {
            earnedOn: '2026-11-01',
            awardedAt: '2026-12-20T08:00:00.000Z',
        },
        'checkins-3': {
            earnedOn: '2026-11-03',
            awardedAt: '2026-12-20T08:00:00.000Z',
        },
        'checkins-7': {
            earnedOn: '2026-11-07',
            awardedAt: '2026-12-20T08:00:00.000Z',
        },
    });
    assert.deepEqual(state.dew, {});
});

test('a save earns First check-in once and a same-day retake adds nothing', async (t) => {
    const { call, setDay, checkIn, badges } = await setup(t);
    assert.equal((await call('GET', '/api/v1/badges')).statusCode, 401);
    await setDay('2026-12-20');
    assert.deepEqual(await badges(), []);
    const saved = await checkIn();
    const first = await badges();
    assert.deepEqual(
        first.map((b) => [b.id, b.earnedOn]),
        [['first-checkin', '2026-12-20']],
    );
    await checkIn({ retakeId: saved.id });
    assert.deepEqual(await badges(), first);
    const wallet = (await call('GET', '/api/v1/wallet')).json() as Wallet;
    assert.equal(wallet.balance, 50 + 15);
});

test('a note and a return after 8 days earn their badges, and deleting keeps them', async (t) => {
    const { call, setDay, checkIn, badges } = await setup(t);
    await setDay('2026-12-20');
    await checkIn();
    await setDay('2026-12-28');
    const back = await checkIn({ note: 'A slow, kind day.' });
    const ids = (await badges()).map((b) => b.id).sort();
    assert.deepEqual(ids, ['first-checkin', 'first-note', 'welcome-back']);
    const removed = await call('DELETE', `/api/v1/reflections/${back.id}`, {
        expectedRevision: back.revision,
    });
    assert.ok(removed.statusCode < 300, removed.body);
    assert.deepEqual((await badges()).map((b) => b.id).sort(), ids);
    await call('POST', '/api/v1/account/clear', { confirm: 'clear-demo-data' });
    assert.equal((await call('GET', '/api/v1/badges')).statusCode, 401);
});

test('live badges read every check-in day and skip badges already held', async () => {
    const requests: { url: string; init: RequestInit }[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
        requests.push({ url, init });
        if (url.includes('weekly_checkins'))
            return new Response(
                JSON.stringify([
                    { entry_date: '2026-12-01', note: '' },
                    { entry_date: '2026-12-02', note: '  kind  ' },
                ]),
                { status: 200 },
            );
        return new Response(null, { status: 201 });
    }) as typeof fetch;
    try {
        const listed = await listLiveBadgeDays('user-1', 'token', {
            supabaseUrl: 'https://example.supabase.co',
            supabaseAnonKey: 'anon',
        });
        assert.deepEqual(listed, [
            { entryDate: '2026-12-01', hasNote: false },
            { entryDate: '2026-12-02', hasNote: true },
        ]);
        assert.match(requests[0]!.url, /select=entry_date,note/);
        await grantLiveBadges(
            'user-1',
            [{ badgeId: 'first-checkin', earnedOn: '2026-12-01' }],
            {
                supabaseUrl: 'https://example.supabase.co',
                supabaseServiceRoleKey: 'sb_secret_test',
            },
        );
        assert.match(
            requests[1]!.url,
            /user_badges\?on_conflict=user_id,badge_id/,
        );
        assert.match(
            String(
                (requests[1]!.init.headers as Record<string, string>).Prefer,
            ),
            /resolution=ignore-duplicates/,
        );
        assert.deepEqual(JSON.parse(String(requests[1]!.init.body)), [
            {
                user_id: 'user-1',
                badge_id: 'first-checkin',
                earned_on: '2026-12-01',
            },
        ]);
    } finally {
        globalThis.fetch = original;
    }
});

test('the badge migration lets users read and delete their rows but never write them', () => {
    const sql = readFileSync(
        join(
            serverRoot,
            '../supabase/migrations/20261207000000_add_user_badges.sql',
        ),
        'utf8',
    );
    assert.match(sql, /primary key \(user_id, badge_id\)/);
    assert.match(sql, /on delete cascade/);
    assert.doesNotMatch(sql, /for (insert|update|all)/);
});
