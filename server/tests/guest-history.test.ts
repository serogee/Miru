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
    const draft = (
        await a.call('POST', '/api/v1/checkins', { weekDate: '2026-10-28' })
    ).json();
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
                s.weekStart !== draft.weekStart &&
                s.weekStart < '2026-11-16',
        ),
    );
    assert.equal(new Set(samples.map((s) => s.weekStart)).size, 12);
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

test('sample retakes, deletion and explicit preview replacement check ownership, revisions and provenance', async (t) => {
    const f = await fixture('miru-weekly-demo-2');
    t.after(f.cleanup);
    const app = await createApp({ root: f.root, now });
    t.after(() => app.close());
    const a = await client(app);
    await a.call('POST', '/api/v1/auth/preview', { mode: 'first' });
    const samples: Reflection[] = (
        await a.call('GET', '/api/v1/reflections')
    ).json().items;
    const target = samples[0];
    async function retake() {
        const draft = (
            await a.call('POST', '/api/v1/checkins', { retakeId: target.id })
        ).json();
        assert.equal(draft.releaseId, target.result.releaseId);
        const preview = (
            await a.call('POST', `/api/v1/checkins/${draft.id}/submit`, {
                answers: answersFor(f.release, 'SLTD'),
                note: 'Edited sample note',
                expectedRevision: draft.revision,
                idempotencyKey: `retake-${draft.id}`,
            })
        ).json();
        assert.equal(preview.reflection.sampleEdited, true);
        return { draft, preview };
    }
    const one = await retake(),
        two = await retake();
    const updated = await a.call(
        'POST',
        `/api/v1/checkins/${one.draft.id}/save`,
        {
            previewId: one.preview.previewId,
            idempotencyKey: 'sample-retake-save',
        },
    );
    assert.equal(updated.statusCode, 200, updated.body);
    assert.equal(updated.json().id, target.id);
    assert.equal(updated.json().revision, 2);
    assert.equal(updated.json().sampleEdited, true);
    assert.equal(
        (
            await a.call('POST', `/api/v1/checkins/${two.draft.id}/save`, {
                previewId: two.preview.previewId,
                idempotencyKey: 'stale-sample-save',
            })
        ).statusCode,
        409,
    );
    const replacement = samples[1];
    await a.call('POST', '/api/v1/auth/signout');
    const guest = (
        await a.call('POST', '/api/v1/checkins', {
            weekDate: replacement.weekStart,
        })
    ).json();
    const preview = (
        await a.call('POST', `/api/v1/checkins/${guest.id}/submit`, {
            answers: answersFor(f.release),
            note: 'My own week',
            expectedRevision: 0,
            idempotencyKey: 'replace-guest-preview',
        })
    ).json();
    await a.call('POST', '/api/v1/auth/preview', { mode: 'returning' });
    const payload = {
        previewId: preview.previewId,
        idempotencyKey: 'replace-sample-save',
    };
    assert.equal(
        (await a.call('POST', `/api/v1/checkins/${guest.id}/save`, payload))
            .statusCode,
        409,
    );
    assert.equal(
        (
            await a.call('POST', `/api/v1/checkins/${guest.id}/save`, {
                ...payload,
                replaceSample: { id: replacement.id, expectedRevision: 2 },
            })
        ).statusCode,
        409,
    );
    const finalPayload = {
        ...payload,
        replaceSample: { id: replacement.id, expectedRevision: 1 },
    };
    const result = await a.call(
        'POST',
        `/api/v1/checkins/${guest.id}/save`,
        finalPayload,
    );
    assert.equal(result.statusCode, 200, result.body);
    assert.equal(result.json().id, replacement.id);
    assert.equal(result.json().sample, false);
    assert.equal(result.json().sampleEdited, false);
    assert.equal(result.json().revision, 2);
    assert.deepEqual(
        (
            await a.call(
                'POST',
                `/api/v1/checkins/${guest.id}/save`,
                finalPayload,
            )
        ).json(),
        result.json(),
    );
    const exported = (
        await a.call('POST', `/api/v1/reflections/${replacement.id}/export`, {
            answers: true,
            result: true,
            format: 'json',
        })
    ).json();
    assert.equal(exported.note, 'My own week');
    assert.equal(exported.result.weeklyCode, 'RPCE-MRA');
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
});
