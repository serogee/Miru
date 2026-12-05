import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays } from '../../shared/dates.ts';
import {
    driftStateKey,
    driftStateLabel,
    pulseWellnessTScore,
} from '../../shared/pulse.ts';
import {
    buildDriftFlow,
    buildRadarSnapshot,
    buildWeatherWave,
    resolvePulseDemoMode,
} from '../src/pulse.ts';
import { generateDemoPulseRows } from '../src/pulse-demo.ts';
import { createApp } from '../src/server.ts';
import { readLivePulseSourceRows } from '../src/store/supabase.ts';
import type { LiveStore, PulseSourceRow } from '../src/store/types.ts';
import { answersFor, fixture } from './test-fixture.ts';

function makeRow(
    userId: string,
    entryDate: string,
    code: string,
    opts?: {
        releaseVersion?: string;
        tScores?: {
            rest: number;
            feelings: number;
            pressure: number;
            energy: number;
        };
        contextCode?: string;
    },
): PulseSourceRow {
    const releaseVersion = opts?.releaseVersion ?? 'miru-weekly-v1-adult';
    const isPed = releaseVersion.includes('pediatric');
    const t = opts?.tScores ?? {
        rest: code[0] === 'S' ? 60 : 44,
        feelings: isPed
            ? code[1] === 'P'
                ? 56
                : 38
            : code[1] === 'L'
              ? 60
              : 44,
        pressure: code[2] === 'T' ? 60 : 44,
        energy: code[3] === 'D' ? 60 : 44,
    };
    return {
        userId,
        entryDate,
        releaseVersion,
        code,
        contextCode: opts?.contextCode ?? 'MFA',
        dimensions: [
            {
                id: 'rest',
                letter: code[0]!,
                tScore: t.rest,
                orientation: 'low',
            },
            {
                id: 'feelings',
                letter: code[1]!,
                tScore: t.feelings,
                orientation: isPed ? 'high' : 'low',
            },
            {
                id: 'pressure',
                letter: code[2]!,
                tScore: t.pressure,
                orientation: 'high',
            },
            {
                id: 'energy',
                letter: code[3]!,
                tScore: t.energy,
                orientation: 'low',
            },
        ],
    };
}

test('resolvePulseDemoMode supports true, false, auto, and defaults to auto', () => {
    assert.equal(resolvePulseDemoMode('demo', undefined), 'auto');
    assert.equal(resolvePulseDemoMode('live', undefined), 'auto');
    assert.equal(resolvePulseDemoMode('live', ''), 'auto');
    assert.equal(resolvePulseDemoMode('live', 'true'), 'true');
    assert.equal(resolvePulseDemoMode('live', '1'), 'true');
    assert.equal(resolvePulseDemoMode('demo', 'false'), 'false');
    assert.equal(resolvePulseDemoMode('demo', '0'), 'false');
    assert.equal(resolvePulseDemoMode('live', 'auto'), 'auto');
    assert.equal(resolvePulseDemoMode('demo', 'AUTO'), 'auto');
});

test('pulseWellnessTScore orients all four PROMIS domains upward toward Rested/Positive/Calm/Energized', () => {
    assert.equal(pulseWellnessTScore('rest', 60, 'low'), 40);
    assert.equal(pulseWellnessTScore('feelings', 60, 'low'), 40);
    assert.equal(pulseWellnessTScore('feelings', 60, 'high'), 60);
    assert.equal(pulseWellnessTScore('pressure', 60, 'high'), 40);
    assert.equal(pulseWellnessTScore('energy', 60, 'low'), 40);
    assert.equal(driftStateKey('SPCD', ['rest', 'pressure']), 'SC');
    assert.equal(driftStateLabel('SC', ['rest', 'pressure']), 'Sleepy & Calm');
    assert.equal(
        driftStateLabel('SPCD', ['rest', 'feelings', 'pressure', 'energy']),
        'Sleepy (SPCD)',
    );
});

test('Weather Wave and Radar separate teen and adult releases and deduplicate daily users per window', () => {
    const todayDate = '2026-12-05';
    const rows: PulseSourceRow[] = [];
    // 10 adult users; user-0 checks in 5 times with extreme score, others check in once.
    for (let d = 0; d < 5; d++) {
        rows.push(
            makeRow('adult-0', addDays(todayDate, -d), 'SLTD', {
                tScores: { rest: 75, feelings: 75, pressure: 75, energy: 75 },
            }),
        );
    }
    for (let u = 1; u < 10; u++) {
        rows.push(
            makeRow(`adult-${u}`, todayDate, 'RPCE', {
                tScores: { rest: 40, feelings: 40, pressure: 40, energy: 40 },
            }),
        );
    }
    // 2 pediatric users (below minUsers = 10)
    rows.push(
        makeRow('ped-1', todayDate, 'RPCE', {
            releaseVersion: 'miru-weekly-v1-pediatric',
        }),
    );
    rows.push(
        makeRow('ped-2', todayDate, 'RPCE', {
            releaseVersion: 'miru-weekly-v1-pediatric',
        }),
    );

    const adultRadar = buildRadarSnapshot(rows, null, {
        todayDate,
        releaseKind: 'adult',
        minUsers: 10,
    });
    assert.equal(adultRadar.status, 'ready');
    assert.equal(adultRadar.distinctUsers, 10);
    // Deduplicated median across 9 users at T 60 (100-40) and 1 user at T 25 (100-75) is 60.
    assert.equal(adultRadar.clearing?.rest, 60);

    const pedRadar = buildRadarSnapshot(rows, null, {
        todayDate,
        releaseKind: 'pediatric',
        minUsers: 10,
    });
    assert.equal(pedRadar.status, 'insufficient');
    assert.equal(pedRadar.clearing, null);

    const adultWave = buildWeatherWave(rows, {
        todayDate,
        window: '14d',
        releaseKind: 'adult',
        minUsers: 10,
    });
    assert.equal(adultWave.status, 'ready');
    assert.equal(adultWave.distinctUsers, 10);
    assert.ok(adultWave.points.length >= 1);

    const pedWave = buildWeatherWave(rows, {
        todayDate,
        window: '14d',
        releaseKind: 'pediatric',
        minUsers: 10,
    });
    assert.equal(pedWave.status, 'insufficient');
});

test('Drift Flow pairs 7-14 day transitions, applies start-only lean filters, enforces k-anonymity, and folds 4D buckets', () => {
    const todayDate = '2026-12-05';
    const demoRows = generateDemoPulseRows(todayDate);

    // 2D unfiltered clearing flow (~7 days ago -> Today)
    const weekFlow = buildDriftFlow(demoRows, {
        todayDate,
        scope: 'clearing',
        window: 'week',
        dims: ['rest', 'pressure'],
        leans: { rest: null, feelings: null, pressure: null, energy: null },
        minUsers: 10,
        demoData: true,
    });
    assert.equal(weekFlow.status, 'ready');
    assert.equal(weekFlow.resolvedWindow, 'week');
    assert.equal(weekFlow.leftAxisLabel, '~7 days ago');
    assert.equal(weekFlow.rightAxisLabel, 'Today');
    assert.ok(weekFlow.distinctUsers >= 10);
    assert.ok(weekFlow.ribbons.length > 0);

    // Start-only lean filter (Rest: Sleepy) MUST still allow Rested outcomes on the right!
    const sleepyStart = buildDriftFlow(demoRows, {
        todayDate,
        scope: 'clearing',
        window: '30d',
        dims: ['rest'],
        leans: { rest: 'S', feelings: null, pressure: null, energy: null },
        minUsers: 10,
        demoData: true,
    });
    assert.equal(sleepyStart.status, 'ready');
    assert.deepEqual(
        sleepyStart.leftNodes.map((n) => n.id),
        ['S'],
    );
    assert.ok(
        sleepyStart.rightNodes.some((n) => n.id === 'R'),
        'expected recovery flow S -> R to remain visible',
    );

    // Narrow filter below minUsers returns filtered-too-narrow with zero counts leaked
    const tooNarrow = buildDriftFlow(demoRows, {
        todayDate,
        scope: 'clearing',
        window: 'week',
        dims: ['rest', 'pressure'],
        leans: { rest: 'S', feelings: 'L', pressure: 'T', energy: 'D' },
        minUsers: 30,
        demoData: true,
    });
    assert.equal(tooNarrow.status, 'filtered-too-narrow');
    assert.deepEqual(tooNarrow.leftNodes, []);
    assert.deepEqual(tooNarrow.ribbons, []);

    // 4D clearing flow folds small buckets cleanly
    const fourDim = buildDriftFlow(demoRows, {
        todayDate,
        scope: 'clearing',
        window: '30d',
        dims: ['rest', 'feelings', 'pressure', 'energy'],
        leans: { rest: null, feelings: null, pressure: null, energy: null },
        minUsers: 10,
        demoData: true,
    });
    assert.equal(fourDim.status, 'ready');
    assert.equal(fourDim.dims.length, 4);
    assert.ok(fourDim.leftNodes.length >= 2);

    // User scope has no k-anonymity floor and marks latestPair
    const userRows: PulseSourceRow[] = [
        makeRow('u-1', addDays(todayDate, -15), 'SLTD'),
        makeRow('u-1', addDays(todayDate, -8), 'SPCD'),
        makeRow('u-1', todayDate, 'RPCE'),
    ];
    const myDrifts = buildDriftFlow(userRows, {
        todayDate,
        scope: 'user',
        window: 'all',
        dims: ['rest', 'pressure'],
        leans: { rest: null, feelings: null, pressure: null, energy: null },
        minUsers: 1,
        demoData: false,
    });
    assert.equal(myDrifts.status, 'ready');
    assert.equal(myDrifts.totalPairs, 2);
    assert.deepEqual(myDrifts.latestPair, {
        from: 'SC',
        to: 'RC',
        fromDate: addDays(todayDate, -8),
        toDate: todayDate,
    });
    assert.equal(myDrifts.ribbons.filter((r) => r.isLatest).length, 1);
});

test('GET /api/v1/pulse and /api/v1/pulse/drift serve guests write-free, support auto demo fallback, and personalize signed-in users', async (t) => {
    const f = await fixture('miru-weekly-demo-2');
    t.after(f.cleanup);

    let currentTime = new Date('2026-12-05T12:00:00Z');
    const app = await createApp({
        root: f.root,
        now: () => currentTime,
        pulse: { demoMode: 'auto', minUsers: 10 },
    });
    t.after(() => app.close());

    // Guest hit is write-free (sets no demo cookie) and gets demo clearing data via auto fallback.
    const guestPulse = await app.inject({ url: '/api/v1/pulse?window=30d' });
    assert.equal(guestPulse.statusCode, 200, guestPulse.body);
    assert.equal(guestPulse.headers['set-cookie'], undefined);
    const body = guestPulse.json();
    assert.equal(body.demoData, true);
    assert.equal(body.wave.status, 'ready');
    assert.equal(body.radar.status, 'ready');
    assert.equal(body.radar.user, null);
    assert.equal(body.summary.status, 'ready');
    assert.equal(body.summary.personalTieIn, null);
    // Ensure zero PII or normBand leakage in response JSON.
    assert.doesNotMatch(
        guestPulse.body,
        /pulse-demo-user|normBand|dateOfBirth|Moderate|Severe/,
    );

    // Guest requesting scope=user gets unauthenticated status cleanly (200 JSON, no error crash).
    const guestUserDrift = await app.inject({
        url: '/api/v1/pulse/drift?scope=user',
    });
    assert.equal(guestUserDrift.statusCode, 200);
    assert.equal(guestUserDrift.json().status, 'unauthenticated');

    // Guest clearing drift works interactively with dims & lean filters.
    const guestClearingDrift = await app.inject({
        url: '/api/v1/pulse/drift?scope=clearing&window=30d&dims=rest,pressure&rest=S',
    });
    assert.equal(guestClearingDrift.statusCode, 200, guestClearingDrift.body);
    assert.equal(guestClearingDrift.json().status, 'ready');
    assert.equal(guestClearingDrift.json().demoData, true);

    // Signed-in demo user gets personal My drifts and can toggle shareAnonymousPulse preference.
    const acc = await app.inject('/api/v1/account');
    const cookie = acc.headers['set-cookie']!.toString().split(';')[0]!;
    await app.inject({
        method: 'POST',
        url: '/api/v1/auth/preview',
        headers: { cookie },
        payload: { mode: 'returning' },
    });

    const myDrift = await app.inject({
        url: '/api/v1/pulse/drift?scope=user&window=all&dims=rest,pressure',
        headers: { cookie },
    });
    assert.equal(myDrift.statusCode, 200, myDrift.body);
    assert.equal(myDrift.json().status, 'ready');
    assert.ok(myDrift.json().totalPairs >= 1);

    // Preferences opt-out round-trip
    const prefRes = await app.inject({
        method: 'PUT',
        url: '/api/v1/preferences',
        headers: { cookie },
        payload: {
            weekStartsOn: 1,
            reducedMotion: false,
            suggestions: false,
            shareAnonymousPulse: false,
        },
    });
    assert.equal(prefRes.statusCode, 200, prefRes.body);
    assert.equal(prefRes.json().shareAnonymousPulse, false);
});

test('live mode with demoMode=false excludes opted-out users and enforces minUsers threshold', async (t) => {
    const f = await fixture('miru-weekly-demo-2');
    t.after(f.cleanup);

    const todayDate = '2026-12-05';
    const liveRows = [
        makeRow('u1', todayDate, 'RPCE'),
        makeRow('u2', todayDate, 'SPCD'),
    ];
    const mockLiveStore = {
        readPulseSourceRows: async () => liveRows,
    } as unknown as LiveStore;

    const app = await createApp({
        root: f.root,
        mode: 'live',
        now: () => new Date('2026-12-05T12:00:00Z'),
        liveStore: mockLiveStore,
        pulse: { demoMode: 'false', minUsers: 10 },
    });
    t.after(() => app.close());

    const res = await app.inject('/api/v1/pulse');
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.demoData, false);
    assert.equal(body.wave.status, 'insufficient');
    assert.equal(body.radar.status, 'insufficient');
    assert.equal(body.summary.status, 'insufficient');

    // Verify readLivePulseSourceRows filters opted-out users and strips PII/normBand.
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
        if (url.includes('/rest/v1/user_settings')) {
            return new Response(JSON.stringify([{ user_id: 'u-opt-out' }]), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        }
        return new Response(
            JSON.stringify([
                {
                    user_id: 'u-opt-out',
                    entry_date: todayDate,
                    release_version: 'miru-weekly-v1-adult',
                    result: {
                        code: 'SLTD',
                        contextCode: 'HIB',
                        dimensions: [],
                    },
                },
                {
                    user_id: 'u-ok',
                    entry_date: todayDate,
                    release_version: 'miru-weekly-v1-adult',
                    result: {
                        code: 'RPCE',
                        contextCode: 'MFA',
                        dimensions: [
                            {
                                id: 'rest',
                                letter: 'R',
                                tScore: 44,
                                orientation: 'low',
                                normBand: 'Within normal limits',
                            },
                        ],
                    },
                },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
    }) as typeof fetch;

    try {
        const fetched = await readLivePulseSourceRows('2026-11-01', {
            supabaseUrl: 'https://example.supabase.co',
            supabaseServiceRoleKey: 'sb_secret_test',
        });
        assert.equal(fetched.length, 1);
        assert.equal(fetched[0]!.userId, 'u-ok');
        assert.equal(
            'normBand' in
                (fetched[0]!.dimensions[0] as Record<string, unknown>),
            false,
        );
    } finally {
        globalThis.fetch = originalFetch;
    }

    // Confirm demo store also skips opted-out owners when demoMode='false'.
    const demoApp = await createApp({
        root: f.root,
        now: () => new Date('2026-12-05T12:00:00Z'),
        pulse: { demoMode: 'false', minUsers: 1 },
    });
    t.after(() => demoApp.close());
    const acc = await demoApp.inject('/api/v1/account');
    const cookie = acc.headers['set-cookie']!.toString().split(';')[0]!;
    await demoApp.inject({
        method: 'POST',
        url: '/api/v1/auth/preview',
        headers: { cookie },
        payload: { mode: 'first' },
    });
    const d = (
        await demoApp.inject({
            method: 'POST',
            url: '/api/v1/checkins',
            headers: { cookie },
            payload: {},
        })
    ).json();
    const p = (
        await demoApp.inject({
            method: 'POST',
            url: `/api/v1/checkins/${d.id}/submit`,
            headers: { cookie },
            payload: {
                answers: answersFor(f.release),
                note: 'private note',
                expectedRevision: 0,
                idempotencyKey: 'pulse-opt-out-submit',
            },
        })
    ).json();
    await demoApp.inject({
        method: 'POST',
        url: `/api/v1/checkins/${d.id}/save`,
        headers: { cookie },
        payload: {
            previewId: p.previewId,
            idempotencyKey: 'pulse-opt-out-save',
        },
    });
    await demoApp.inject({
        method: 'PUT',
        url: '/api/v1/preferences',
        headers: { cookie },
        payload: {
            weekStartsOn: 1,
            reducedMotion: false,
            suggestions: false,
            shareAnonymousPulse: false,
        },
    });
    const optedOutPulse = await demoApp.inject('/api/v1/pulse');
    assert.equal(optedOutPulse.json().summary.distinctUsers, 0);
});

test('readLivePulseSourceRows fails closed when the opt-out list cannot be read', async () => {
    const originalFetch = globalThis.fetch;
    let checkinReads = 0;
    globalThis.fetch = (async (url: string) => {
        if (url.includes('/rest/v1/user_settings')) {
            return new Response('upstream error', { status: 503 });
        }
        checkinReads += 1;
        return new Response('[]', { status: 200 });
    }) as typeof fetch;
    try {
        await assert.rejects(
            readLivePulseSourceRows('2026-11-01', {
                supabaseUrl: 'https://example.supabase.co',
                supabaseServiceRoleKey: 'sb_secret_test',
            }),
            /could not be loaded/,
        );
        assert.equal(checkinReads, 0);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('readLivePulseSourceRows reads every page of opt-outs and check-ins', async () => {
    const originalFetch = globalThis.fetch;
    const ranges: string[] = [];
    const page = (offset: number, size: number, prefix: string) =>
        Array.from({ length: size }, (_, i) => ({
            user_id: `${prefix}-${offset + i}`,
            entry_date: '2026-12-01',
            release_version: 'miru-weekly-v1-adult',
            result: { code: 'RPCE', contextCode: 'MFA', dimensions: [] },
        }));
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
        const range = new Headers(init?.headers).get('Range') ?? '';
        const offset = Number(range.split('-')[0]);
        const isOptOut = url.includes('/rest/v1/user_settings');
        ranges.push(`${isOptOut ? 'opt' : 'rows'}:${range}`);
        assert.doesNotMatch(url, /limit=/);
        const size = offset === 0 ? 1000 : 2;
        const body = isOptOut
            ? Array.from({ length: size }, (_, i) => ({
                  user_id: `u-${offset + i}`,
              }))
            : page(offset, size, 'u');
        return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;
    try {
        const fetched = await readLivePulseSourceRows('2026-11-01', {
            supabaseUrl: 'https://example.supabase.co',
            supabaseServiceRoleKey: 'sb_secret_test',
        });
        assert.deepEqual(ranges, [
            'opt:0-999',
            'opt:1000-1999',
            'rows:0-999',
            'rows:1000-1999',
        ]);
        // Every check-in belongs to an opted-out user across both pages.
        assert.equal(fetched.length, 0);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('Clearing drift never shows a node or ribbon describing fewer than five people', () => {
    const todayDate = '2026-12-05';
    const rows: PulseSourceRow[] = [];
    const prior = addDays(todayDate, -8);
    // 12 people move S -> R, 2 move R -> S (a small cell that must stay hidden).
    for (let i = 0; i < 12; i++) {
        rows.push(makeRow(`big-${i}`, prior, 'SPCE'));
        rows.push(makeRow(`big-${i}`, todayDate, 'RPCE'));
    }
    for (let i = 0; i < 2; i++) {
        rows.push(makeRow(`small-${i}`, prior, 'RPCE'));
        rows.push(makeRow(`small-${i}`, todayDate, 'SPCE'));
    }
    const flow = buildDriftFlow(rows, {
        todayDate,
        scope: 'clearing',
        window: 'week',
        dims: ['rest'],
        leans: { rest: null, feelings: null, pressure: null, energy: null },
        minUsers: 10,
        demoData: false,
    });
    assert.equal(flow.status, 'ready');
    assert.equal(flow.foldedSmallBuckets, true);
    assert.deepEqual(
        flow.ribbons.map((r) => [r.from, r.to, r.count]),
        [['S', 'R', 12]],
    );
    for (const node of [...flow.leftNodes, ...flow.rightNodes]) {
        assert.ok(node.count >= 5, `node ${node.id} shows ${node.count}`);
    }
    assert.equal(flow.totalPairs, 12);

    // The same small flow stays visible in the person's own drifts.
    const mine = buildDriftFlow(
        rows.filter((r) => r.userId === 'small-0'),
        {
            todayDate,
            scope: 'user',
            window: 'all',
            dims: ['rest'],
            leans: { rest: null, feelings: null, pressure: null, energy: null },
            minUsers: 1,
            demoData: false,
        },
    );
    assert.deepEqual(
        mine.ribbons.map((r) => [r.from, r.to, r.count]),
        [['R', 'S', 1]],
    );
});
