import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { createApp } from '../src/server.ts';
import { DemoStore } from '../src/store/json.ts';
import { fixture, answersFor } from './test-fixture.ts';
import type { Reflection } from '../../shared/contracts.ts';

async function demoClient(
    app: FastifyInstance,
    initialHeaders?: Record<string, string>,
) {
    const account = await app.inject({
        url: '/api/v1/account',
        headers: initialHeaders,
    });
    const cookie = account.headers['set-cookie']!.toString().split(';')[0];
    return {
        cookie,
        call: (
            method: 'GET' | 'POST' | 'PUT' | 'DELETE',
            url: string,
            payload?: object,
            extraHeaders?: Record<string, string>,
        ) =>
            app.inject({
                method,
                url,
                headers: { cookie, ...extraHeaders },
                ...(payload ? { payload } : {}),
            }),
    };
}

test('past-date creation is rejected, legacy weekDate is rejected, and past-entry retakes return 403 editLocked', async (t) => {
    const f = await fixture('miru-weekly-demo-2');
    t.after(f.cleanup);
    let currentTime = new Date('2026-11-16T10:00:00Z');
    const app = await createApp({ root: f.root, now: () => currentTime });
    t.after(() => app.close());

    const c = await demoClient(app, { 'x-miru-timezone': 'UTC' });
    await c.call('POST', '/api/v1/auth/preview', { mode: 'first' });

    // Reject legacy weekDate payload.
    const legacyRes = await c.call('POST', '/api/v1/checkins', {
        weekDate: '2026-11-10',
    });
    assert.equal(legacyRes.statusCode, 400);
    assert.equal(legacyRes.json().error.code, 'VALIDATION');

    // Reject explicit past entryDate.
    const pastCreate = await c.call('POST', '/api/v1/checkins', {
        entryDate: '2026-11-15',
    });
    assert.equal(pastCreate.statusCode, 400);
    assert.equal(pastCreate.json().error.code, 'VALIDATION');

    // Create and save today's entry (2026-11-16).
    const draft = (await c.call('POST', '/api/v1/checkins', {})).json();
    assert.equal(draft.entryDate, '2026-11-16');
    const preview = (
        await c.call('POST', `/api/v1/checkins/${draft.id}/submit`, {
            answers: answersFor(f.release),
            note: 'Day 1',
            expectedRevision: 0,
            idempotencyKey: 'day1-submit',
        })
    ).json();
    const saved: Reflection = (
        await c.call('POST', `/api/v1/checkins/${draft.id}/save`, {
            previewId: preview.previewId,
            idempotencyKey: 'day1-save',
        })
    ).json();
    assert.equal(saved.entryDate, '2026-11-16');

    // Same-day retake succeeds.
    const sameDayRetake = await c.call('POST', '/api/v1/checkins', {
        retakeId: saved.id,
    });
    assert.equal(sameDayRetake.statusCode, 200);
    assert.equal(sameDayRetake.json().retakeId, saved.id);

    // Advance clock to next day (2026-11-17T01:00:00Z).
    currentTime = new Date('2026-11-17T01:00:00Z');

    // Starting a retake on yesterday's entry returns 403 editLocked.
    const lockedStart = await c.call('POST', '/api/v1/checkins', {
        retakeId: saved.id,
    });
    assert.equal(lockedStart.statusCode, 403);
    assert.equal(lockedStart.json().error.code, 'FORBIDDEN');
    assert.equal(lockedStart.json().error.editLocked, true);

    // Spoofing X-Miru-Timezone to a west-coast zone (where it is still 2026-11-16)
    // MUST NOT unlock editing the past entry.
    const spoofedStart = await c.call(
        'POST',
        '/api/v1/checkins',
        { retakeId: saved.id },
        { 'x-miru-timezone': 'Pacific/Honolulu' },
    );
    assert.equal(spoofedStart.statusCode, 403);
    assert.equal(spoofedStart.json().error.editLocked, true);
});

test('open retake crossing midnight fails on draft, submit, and save with 403 editLocked and clear message', async (t) => {
    const f = await fixture('miru-weekly-demo-2');
    t.after(f.cleanup);
    let currentTime = new Date('2026-11-16T23:50:00Z');
    const app = await createApp({ root: f.root, now: () => currentTime });
    t.after(() => app.close());

    const c = await demoClient(app, { 'x-miru-timezone': 'UTC' });
    await c.call('POST', '/api/v1/auth/preview', { mode: 'first' });

    const initial = (await c.call('POST', '/api/v1/checkins', {})).json();
    const initialPrev = (
        await c.call('POST', `/api/v1/checkins/${initial.id}/submit`, {
            answers: answersFor(f.release),
            note: 'Before midnight',
            expectedRevision: 0,
            idempotencyKey: 'before-midnight-sub',
        })
    ).json();
    const saved: Reflection = (
        await c.call('POST', `/api/v1/checkins/${initial.id}/save`, {
            previewId: initialPrev.previewId,
            idempotencyKey: 'before-midnight-save',
        })
    ).json();

    // Open a retake at 23:55 and submit a preview before midnight.
    const retake = (
        await c.call('POST', '/api/v1/checkins', { retakeId: saved.id })
    ).json();
    const retakePrev = (
        await c.call('POST', `/api/v1/checkins/${retake.id}/submit`, {
            answers: answersFor(f.release, 'SLTD'),
            note: 'Edited before midnight',
            expectedRevision: 0,
            idempotencyKey: 'retake-before-midnight',
        })
    ).json();

    // Cross midnight into 2026-11-17.
    currentTime = new Date('2026-11-17T00:05:00Z');

    // PUT /draft rejected with 403 editLocked.
    const draftRes = await c.call(
        'PUT',
        `/api/v1/checkins/${retake.id}/draft`,
        {
            answers: answersFor(f.release).slice(0, 2),
            note: 'After midnight',
            expectedRevision: 0,
        },
    );
    assert.equal(draftRes.statusCode, 403);
    assert.equal(draftRes.json().error.editLocked, true);
    assert.match(draftRes.json().error.message, /new day/i);

    // POST /submit rejected with 403 editLocked.
    const submitRes = await c.call(
        'POST',
        `/api/v1/checkins/${retake.id}/submit`,
        {
            answers: answersFor(f.release, 'SLTD'),
            note: 'After midnight',
            expectedRevision: 0,
            idempotencyKey: 'retake-after-midnight',
        },
    );
    assert.equal(submitRes.statusCode, 403);
    assert.equal(submitRes.json().error.editLocked, true);
    assert.match(submitRes.json().error.message, /new day/i);

    // POST /save of the pre-midnight preview also rejected with 403 editLocked.
    const saveRes = await c.call('POST', `/api/v1/checkins/${retake.id}/save`, {
        previewId: retakePrev.previewId,
        idempotencyKey: 'retake-save-after-midnight',
    });
    assert.equal(saveRes.statusCode, 403);
    assert.equal(saveRes.json().error.editLocked, true);
    assert.match(saveRes.json().error.message, /new day/i);
});

test('unsaved new draft crossing midnight confirms save-for-today and never silently overwrites an occupied new day', async (t) => {
    const f = await fixture('miru-weekly-demo-2');
    t.after(f.cleanup);
    let currentTime = new Date('2026-11-16T23:55:00Z');
    const app = await createApp({ root: f.root, now: () => currentTime });
    t.after(() => app.close());

    const c = await demoClient(app, { 'x-miru-timezone': 'UTC' });
    await c.call('POST', '/api/v1/auth/preview', { mode: 'first' });

    // Start two new drafts late on 2026-11-16.
    const draftEmptyDay = (await c.call('POST', '/api/v1/checkins', {})).json();
    assert.equal(draftEmptyDay.entryDate, '2026-11-16');

    // Cross midnight into 2026-11-17.
    currentTime = new Date('2026-11-17T00:10:00Z');

    // Draft save & submit STILL SUCCEED across midnight so answers aren't lost.
    const updatedDraft = await c.call(
        'PUT',
        `/api/v1/checkins/${draftEmptyDay.id}/draft`,
        {
            answers: answersFor(f.release).slice(0, 4),
            note: 'Finished after midnight',
            expectedRevision: 0,
        },
    );
    assert.equal(updatedDraft.statusCode, 200);
    const preview1 = await c.call(
        'POST',
        `/api/v1/checkins/${draftEmptyDay.id}/submit`,
        {
            answers: answersFor(f.release),
            note: 'Finished after midnight',
            expectedRevision: 1,
            idempotencyKey: 'rollover-submit-1',
        },
    );
    assert.equal(preview1.statusCode, 200);

    // Unconfirmed save returns 409 with midnightRollover.targetDate = 2026-11-17 (no existingEntry).
    const unconfirmed = await c.call(
        'POST',
        `/api/v1/checkins/${draftEmptyDay.id}/save`,
        {
            previewId: preview1.json().previewId,
            idempotencyKey: 'rollover-unconfirmed',
        },
    );
    assert.equal(unconfirmed.statusCode, 409);
    assert.deepEqual(unconfirmed.json().error.midnightRollover, {
        targetDate: '2026-11-17',
    });

    // Confirmed save-for-today succeeds and stamps entryDate = 2026-11-17.
    const confirmed = await c.call(
        'POST',
        `/api/v1/checkins/${draftEmptyDay.id}/save`,
        {
            previewId: preview1.json().previewId,
            idempotencyKey: 'rollover-confirmed-empty',
            rolloverAction: 'save-for-today',
        },
    );
    assert.equal(confirmed.statusCode, 200, confirmed.body);
    const savedDay2: Reflection = confirmed.json();
    assert.equal(savedDay2.entryDate, '2026-11-17');
    assert.equal(savedDay2.revision, 1);
});

test('unsaved new draft crossing midnight into an already occupied day never silently overwrites', async (t) => {
    const f = await fixture('miru-weekly-demo-2');
    t.after(f.cleanup);
    let currentTime = new Date('2026-11-17T23:50:00Z');
    const app = await createApp({ root: f.root, now: () => currentTime });
    t.after(() => app.close());

    const c = await demoClient(app, { 'x-miru-timezone': 'UTC' });
    await c.call('POST', '/api/v1/auth/preview', { mode: 'first' });

    // Sign out to start a guest draft on 2026-11-17, then cross midnight into 2026-11-18.
    await c.call('POST', '/api/v1/auth/signout');
    const lateGuestDraft = (
        await c.call('POST', '/api/v1/checkins', {})
    ).json();
    assert.equal(lateGuestDraft.entryDate, '2026-11-17');
    const latePreview = (
        await c.call('POST', `/api/v1/checkins/${lateGuestDraft.id}/submit`, {
            answers: answersFor(f.release, 'SLTD'),
            note: 'Late night rollover',
            expectedRevision: 0,
            idempotencyKey: 'late-guest-submit',
        })
    ).json();

    // Advance across midnight to 2026-11-18T00:05Z, sign back into returning account, and create an entry on 2026-11-18.
    currentTime = new Date('2026-11-18T00:05:00Z');
    await c.call('POST', '/api/v1/auth/preview', { mode: 'returning' });
    const day3Draft = (await c.call('POST', '/api/v1/checkins', {})).json();
    const day3Prev = (
        await c.call('POST', `/api/v1/checkins/${day3Draft.id}/submit`, {
            answers: answersFor(f.release),
            note: 'Morning entry on day 3',
            expectedRevision: 0,
            idempotencyKey: 'day3-submit',
        })
    ).json();
    const day3Saved: Reflection = (
        await c.call('POST', `/api/v1/checkins/${day3Draft.id}/save`, {
            previewId: day3Prev.previewId,
            idempotencyKey: 'day3-save',
        })
    ).json();
    assert.equal(day3Saved.entryDate, '2026-11-18');

    // Trying to save lateGuestDraft (from 2026-11-17) without confirmation OR with save-for-today
    // MUST return 409 with existingEntry details and MUST NOT silently overwrite day3Saved!
    const occupiedUnconfirmed = await c.call(
        'POST',
        `/api/v1/checkins/${lateGuestDraft.id}/save`,
        {
            previewId: latePreview.previewId,
            idempotencyKey: 'occupied-unconfirmed',
        },
    );
    assert.equal(occupiedUnconfirmed.statusCode, 409);
    assert.deepEqual(occupiedUnconfirmed.json().error.midnightRollover, {
        targetDate: '2026-11-18',
        existingEntry: {
            id: day3Saved.id,
            entryDate: '2026-11-18',
            revision: 1,
        },
    });

    const occupiedSaveForToday = await c.call(
        'POST',
        `/api/v1/checkins/${lateGuestDraft.id}/save`,
        {
            previewId: latePreview.previewId,
            idempotencyKey: 'occupied-save-for-today',
            rolloverAction: 'save-for-today',
        },
    );
    assert.equal(occupiedSaveForToday.statusCode, 409);

    // Explicit update-today with matching expectedTargetRevision updates day3Saved cleanly.
    const occupiedUpdate = await c.call(
        'POST',
        `/api/v1/checkins/${lateGuestDraft.id}/save`,
        {
            previewId: latePreview.previewId,
            idempotencyKey: 'occupied-update-today',
            rolloverAction: 'update-today',
            expectedTargetRevision: 1,
        },
    );
    assert.equal(occupiedUpdate.statusCode, 200, occupiedUpdate.body);
    assert.equal(occupiedUpdate.json().id, day3Saved.id);
    assert.equal(occupiedUpdate.json().entryDate, '2026-11-18');
    assert.equal(occupiedUpdate.json().revision, 2);
});

test('deleting a single entry leaves adjacent entries intact and cleans up orphaned retake sessions', async (t) => {
    const f = await fixture('miru-weekly-demo-2');
    t.after(f.cleanup);
    let currentTime = new Date('2026-11-16T22:00:00Z');
    const app = await createApp({ root: f.root, now: () => currentTime });
    t.after(() => app.close());

    const c = await demoClient(app, { 'x-miru-timezone': 'UTC' });
    await c.call('POST', '/api/v1/auth/preview', { mode: 'first' });

    const saveForCurrentDay = async (key: string) => {
        const dRes = await c.call('POST', '/api/v1/checkins', {});
        assert.equal(dRes.statusCode, 200, dRes.body);
        const d = dRes.json();
        const pRes = await c.call('POST', `/api/v1/checkins/${d.id}/submit`, {
            answers: answersFor(f.release),
            note: key,
            expectedRevision: 0,
            idempotencyKey: `delete-test-${key}-submit`,
        });
        assert.equal(pRes.statusCode, 200, pRes.body);
        const p = pRes.json();
        const sRes = await c.call('POST', `/api/v1/checkins/${d.id}/save`, {
            previewId: p.previewId,
            idempotencyKey: `delete-test-${key}-save`,
        });
        assert.equal(sRes.statusCode, 200, sRes.body);
        return sRes.json() as Reflection;
    };

    const day1 = await saveForCurrentDay('d1');
    currentTime = new Date('2026-11-17T08:00:00Z');
    const day2 = await saveForCurrentDay('d2');
    const openRetake = (
        await c.call('POST', '/api/v1/checkins', { retakeId: day2.id })
    ).json();

    // Delete day2 only.
    const del = await c.call('DELETE', `/api/v1/reflections/${day2.id}`, {
        expectedRevision: 1,
    });
    assert.equal(del.statusCode, 200);

    // Adjacent day1 is completely unaffected.
    const day1After = await c.call('GET', `/api/v1/reflections/${day1.id}`);
    assert.equal(day1After.statusCode, 200);
    assert.equal(day1After.json().entryDate, '2026-11-16');

    // Orphaned retake session was cleaned up.
    const orphanAfter = await c.call(
        'GET',
        `/api/v1/checkins/${openRetake.id}`,
    );
    assert.equal(orphanAfter.statusCode, 404);
});

test('DemoStore resets legacy schemaVersion 1 JSON state cleanly while still rejecting corrupt JSON', async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'miru-store-reset-'));
    t.after(() => rm(dir, { recursive: true, force: true }));

    const legacyFile = join(dir, 'legacy.json');
    await writeFile(
        legacyFile,
        JSON.stringify({
            schemaVersion: 1,
            browserSessions: {},
            owners: {},
            profiles: {},
            checkins: {},
            reflections: {
                old: {
                    summary: { weekStart: '2026-10-01', weekEnd: '2026-10-07' },
                },
            },
            examples: {},
            revisions: {},
            saveKeys: {},
        }),
        'utf8',
    );
    const store = await DemoStore.open(legacyFile);
    assert.equal(store.snapshot().schemaVersion, 2);
    assert.deepEqual(store.snapshot().reflections, {});

    const corruptFile = join(dir, 'corrupt.json');
    await writeFile(corruptFile, '{ not valid json', 'utf8');
    await assert.rejects(() => DemoStore.open(corruptFile));
});
