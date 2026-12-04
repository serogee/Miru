import test from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { createApp } from '../src/server.ts';
import { fixture, answersFor, serverRoot } from './test-fixture.ts';
import { loadRelease } from '../src/config.ts';
import type { Reflection } from '../../shared/contracts.ts';

async function client(app: FastifyInstance) {
    const account = await app.inject('/api/v1/account');
    const cookie = account.headers['set-cookie']!.toString().split(';')[0];
    return {
        cookie,
        account: account.json(),
        call: (
            method: 'GET' | 'POST' | 'PUT' | 'DELETE',
            url: string,
            payload?: object,
        ) =>
            app.inject({
                method,
                url,
                headers: { cookie },
                ...(payload ? { payload } : {}),
            }),
    };
}
const now = () => new Date('2026-11-16T08:00:00Z');

test('context release changes preserve old drafts, samples, retakes and exports', async (t) => {
    const f = await fixture('miru-weekly-demo-4');
    t.after(f.cleanup);
    const next = await loadRelease(serverRoot, 'miru-weekly-demo-5');
    let active = f.release;
    const app = await createApp({
        root: f.root,
        now,
        configuration: {
            load: async (id) =>
                id === f.release.manifest.releaseId
                    ? f.release
                    : id === next.manifest.releaseId
                      ? next
                      : active,
        },
    });
    t.after(() => app.close());
    const a = await client(app);
    await a.call('POST', '/api/v1/auth/preview', { mode: 'returning' });
    const samples: Reflection[] = (
        await a.call('GET', '/api/v1/reflections')
    ).json().items;
    const draft = (await a.call('POST', '/api/v1/checkins', {})).json();
    active = next;
    const preview = (
        await a.call('POST', `/api/v1/checkins/${draft.id}/submit`, {
            answers: answersFor(f.release),
            note: '',
            expectedRevision: 0,
            idempotencyKey: 'context-old-preview',
        })
    ).json();
    assert.equal(preview.reflection.result.contextCode, 'MRA');
    const saved = (
        await a.call('POST', `/api/v1/checkins/${draft.id}/save`, {
            previewId: preview.previewId,
            idempotencyKey: 'context-old-save',
        })
    ).json();
    const retake = (
        await a.call('POST', '/api/v1/checkins', { retakeId: saved.id })
    ).json();
    assert.equal(retake.releaseId, 'miru-weekly-demo-4');
    const exported = (
        await a.call('POST', `/api/v1/reflections/${saved.id}/export`, {
            answers: false,
            result: true,
            format: 'json',
        })
    ).json();
    assert.equal(exported.result.weeklyCode, 'RPCE-MRA');
    assert.deepEqual(
        exported.result.contextDimensions,
        preview.reflection.result.contextDimensions,
    );
    await a.call('POST', '/api/v1/auth/signout');
    await a.call('POST', '/api/v1/auth/preview', { mode: 'returning' });
    const retained: Reflection[] = (
        await a.call('GET', '/api/v1/reflections')
    ).json().items;
    assert.deepEqual(
        retained.filter((r) => r.sample),
        samples,
    );
    const b = await client(app);
    await b.call('POST', '/api/v1/auth/preview', { mode: 'first' });
    const freshSamples: Reflection[] = (
        await b.call('GET', '/api/v1/reflections')
    ).json().items;
    assert.equal(freshSamples.length, 12);
    assert.ok(
        freshSamples.every(
            (r) =>
                r.result.releaseId === next.manifest.releaseId &&
                /^[MH?][FI?][AB?]$/.test(r.result.contextCode!),
        ),
    );
    const fresh = (await b.call('POST', '/api/v1/checkins', {})).json();
    assert.equal(fresh.releaseId, next.manifest.releaseId);
    const freshPreview = (
        await b.call('POST', `/api/v1/checkins/${fresh.id}/submit`, {
            answers: answersFor(next),
            note: '',
            expectedRevision: 0,
            idempotencyKey: 'context-new-preview',
        })
    ).json();
    const freshExport = (
        await b.call(
            'POST',
            `/api/v1/checkins/${fresh.id}/previews/${freshPreview.previewId}/export`,
            { answers: false, result: true, format: 'json' },
        )
    ).json();
    assert.equal(freshExport.result.weeklyCode, 'RPCE-MFA');
});

test('guest results stay private and sign-in seeds owned sample weeks once without occupying the draft week', async (t) => {
    const f = await fixture('miru-weekly-demo-2');
    t.after(f.cleanup);
    let app = await createApp({ root: f.root, now });
    t.after(() => app.close());
    const a = await client(app);
    assert.equal(a.account.needsProfileSetup, false);
    assert.equal((await a.call('GET', '/api/v1/reflections')).statusCode, 401);
    assert.equal(
        (await a.call('GET', '/api/v1/reflections?source=examples')).statusCode,
        401,
    );
    const draft = (await a.call('POST', '/api/v1/checkins', {})).json();
    const preview = (
        await a.call('POST', `/api/v1/checkins/${draft.id}/submit`, {
            answers: answersFor(f.release),
            note: 'Guest note',
            expectedRevision: 0,
            idempotencyKey: 'guest-before-login',
        })
    ).json();
    assert.equal(
        (
            await a.call(
                'GET',
                `/api/v1/checkins/${draft.id}/previews/${preview.previewId}`,
            )
        ).statusCode,
        200,
    );
    assert.equal(
        (
            await a.call('POST', `/api/v1/checkins/${draft.id}/save`, {
                previewId: preview.previewId,
                idempotencyKey: 'guest-save-blocked',
            })
        ).statusCode,
        401,
    );
    const signed = (
        await a.call('POST', '/api/v1/auth/preview', { mode: 'first' })
    ).json();
    assert.equal(signed.needsProfileSetup, true);
    const samples: Reflection[] = (
        await a.call('GET', '/api/v1/reflections')
    ).json().items;
    assert.equal(samples.length, 12);
    assert.ok(
        samples.every(
            (s) =>
                s.sample &&
                !s.sampleEdited &&
                s.entryDate !== draft.entryDate &&
                s.entryDate < '2026-11-16',
        ),
    );
    assert.equal(new Set(samples.map((s) => s.entryDate)).size, 12);
    // Verify daily spacing includes consecutive days and a > 7-day gap (11 days).
    const datesAsc = samples.map((s) => s.entryDate).sort();
    const diffs = datesAsc
        .slice(1)
        .map(
            (d, i) =>
                (Date.parse(`${d}T00:00:00Z`) -
                    Date.parse(`${datesAsc[i]}T00:00:00Z`)) /
                86_400_000,
        );
    assert.ok(diffs.includes(1), 'samples include consecutive daily entries');
    assert.ok(
        diffs.some((gap) => gap > 7),
        'samples include a > 7-day gap for trend gap rendering',
    );
    assert.equal(new Set(samples.map((s) => s.result.body.variant)).size, 3);
    assert.ok(samples.some((s) => s.result.contextCode!.includes('?')));
    const answers = (
        await a.call('GET', `/api/v1/reflections/${samples[0].id}/answers`)
    ).json();
    assert.ok(
        answers.answers.every((r: { categoryId?: string }) => r.categoryId),
    );
    const b = await client(app);
    assert.equal(
        (await b.call('GET', `/api/v1/reflections/${samples[0].id}`))
            .statusCode,
        401,
    );
    await b.call('POST', '/api/v1/auth/preview', { mode: 'returning' });
    const other: Reflection[] = (
        await b.call('GET', '/api/v1/reflections')
    ).json().items;
    assert.equal(other.length, 12);
    assert.ok(other.every((s) => !samples.some((a) => a.id === s.id)));
    for (const suffix of ['', '/answers'])
        assert.equal(
            (
                await b.call(
                    'GET',
                    `/api/v1/reflections/${samples[0].id}${suffix}`,
                )
            ).statusCode,
            403,
        );
    assert.equal(
        (
            await b.call(
                'POST',
                `/api/v1/reflections/${samples[0].id}/export`,
                { answers: true, result: true, format: 'json' },
            )
        ).statusCode,
        403,
    );
    await a.call('DELETE', `/api/v1/reflections/${samples[0].id}`, {
        expectedRevision: 1,
    });
    await a.call('POST', '/api/v1/auth/signout');
    assert.equal(
        (
            await a.call('POST', '/api/v1/auth/preview', { mode: 'returning' })
        ).json().needsProfileSetup,
        false,
    );
    assert.equal(
        (await a.call('GET', '/api/v1/reflections')).json().items.length,
        11,
    );
    await app.close();
    app = await createApp({ root: f.root, now });
    const afterRestart = await app.inject({
        url: '/api/v1/reflections',
        headers: {
            cookie: (await app.inject('/api/v1/account')).headers[
                'set-cookie'
            ]!.toString().split(';')[0],
        },
    });
    assert.equal(afterRestart.statusCode, 401);
    const saved = (
        await app.inject({
            url: '/api/v1/reflections',
            headers: { cookie: a.cookie },
        })
    ).json().items;
    assert.equal(saved.length, 11);
});

test('same-day retakes, past sample edit lock, and deletion check ownership, revisions and provenance', async (t) => {
    const f = await fixture('miru-weekly-demo-2');
    t.after(f.cleanup);
    const app = await createApp({ root: f.root, now });
    t.after(() => app.close());
    const a = await client(app);
    await a.call('POST', '/api/v1/auth/preview', { mode: 'first' });
    const samples: Reflection[] = (
        await a.call('GET', '/api/v1/reflections')
    ).json().items;
    // Past sample entries are locked from editing but can still be deleted.
    const pastSample = samples[0];
    const lockedRetake = await a.call('POST', '/api/v1/checkins', {
        retakeId: pastSample.id,
    });
    assert.equal(lockedRetake.statusCode, 403);
    assert.equal(lockedRetake.json().error.editLocked, true);

    // Save today's entry first, then verify same-day retake revision checks.
    const initialDraft = (await a.call('POST', '/api/v1/checkins', {})).json();
    const initialPreview = (
        await a.call('POST', `/api/v1/checkins/${initialDraft.id}/submit`, {
            answers: answersFor(f.release),
            note: 'My own day',
            expectedRevision: 0,
            idempotencyKey: 'initial-today-preview',
        })
    ).json();
    const target: Reflection = (
        await a.call('POST', `/api/v1/checkins/${initialDraft.id}/save`, {
            previewId: initialPreview.previewId,
            idempotencyKey: 'initial-today-save',
        })
    ).json();
    assert.equal(target.sample, false);
    assert.equal(target.revision, 1);

    async function retake() {
        const draft = (
            await a.call('POST', '/api/v1/checkins', { retakeId: target.id })
        ).json();
        assert.equal(draft.releaseId, target.result.releaseId);
        const preview = (
            await a.call('POST', `/api/v1/checkins/${draft.id}/submit`, {
                answers: answersFor(f.release, 'SLTD'),
                note: 'Updated today note',
                expectedRevision: draft.revision,
                idempotencyKey: `retake-${draft.id}`,
            })
        ).json();
        return { draft, preview };
    }
    const one = await retake(),
        two = await retake();
    const updated = await a.call(
        'POST',
        `/api/v1/checkins/${one.draft.id}/save`,
        {
            previewId: one.preview.previewId,
            idempotencyKey: 'today-retake-save',
        },
    );
    assert.equal(updated.statusCode, 200, updated.body);
    assert.equal(updated.json().id, target.id);
    assert.equal(updated.json().revision, 2);
    assert.equal(
        (
            await a.call('POST', `/api/v1/checkins/${two.draft.id}/save`, {
                previewId: two.preview.previewId,
                idempotencyKey: 'stale-retake-save',
            })
        ).statusCode,
        409,
    );
    const exported = (
        await a.call('POST', `/api/v1/reflections/${target.id}/export`, {
            answers: true,
            result: true,
            format: 'json',
        })
    ).json();
    assert.equal(exported.note, 'Updated today note');
    assert.ok(
        !JSON.stringify(exported).match(
            /dateOfBirth|ageAtMeasurement|weightKg/,
        ),
    );
    assert.equal(
        (
            await a.call('DELETE', `/api/v1/reflections/${target.id}`, {
                expectedRevision: 1,
            })
        ).statusCode,
        409,
    );
    assert.equal(
        (
            await a.call('DELETE', `/api/v1/reflections/${target.id}`, {
                expectedRevision: 2,
            })
        ).statusCode,
        200,
    );
    assert.equal(
        (
            await a.call('DELETE', `/api/v1/reflections/${pastSample.id}`, {
                expectedRevision: 1,
            })
        ).statusCode,
        200,
    );
});
