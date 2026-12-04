import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.ts';
import { fixture, answersFor } from './test-fixture.ts';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { publishRelease } from '../src/config.ts';
import { emptyProfile } from '../../shared/contracts.ts';

test('profile setup, unsaved profile replacement and preview exports preserve private and historical data', async (t) => {
    const f = await fixture('miru-weekly-demo-2');
    t.after(f.cleanup);
    let app = await createApp({ root: f.root });
    t.after(() => app.close());
    const first = await app.inject('/api/v1/account');
    const cookie = first.headers['set-cookie']!.toString().split(';')[0];
    const call = (
        method: 'GET' | 'POST' | 'PUT',
        url: string,
        payload?: object,
    ) =>
        app.inject({
            method,
            url,
            headers: { cookie },
            ...(payload ? { payload } : {}),
        });
    assert.equal(first.json().needsProfileSetup, false);
    assert.equal(
        (
            await call('POST', '/api/v1/profile/skip', { expectedRevision: 0 })
        ).json().setupStatus,
        'skipped',
    );
    const original = (await call('POST', '/api/v1/checkins', {})).json();
    const submitted = (
        await call('POST', `/api/v1/checkins/${original.id}/submit`, {
            answers: answersFor(f.release),
            note: 'Private weekly note',
            expectedRevision: 0,
            idempotencyKey: 'profile-original',
        })
    ).json();
    const exportPath = `/api/v1/checkins/${original.id}/previews/${submitted.previewId}/export`;
    const exported = await call('POST', exportPath, {
        answers: false,
        result: true,
        format: 'json',
    });
    assert.equal(exported.statusCode, 200, exported.body);
    assert.equal(exported.json().result.weeklyCode, 'RPCE-MRA');
    assert.ok(!exported.body.includes('Private weekly note'));
    assert.ok(!exported.body.includes('dateOfBirth'));
    assert.equal(
        (
            await app.inject({
                method: 'POST',
                url: exportPath,
                payload: { answers: true, result: true, format: 'text' },
            })
        ).statusCode,
        403,
    );
    assert.equal(
        (
            await call('POST', '/api/v1/auth/preview', { mode: 'returning' })
        ).json().needsProfileSetup,
        true,
    );
    await call('PUT', '/api/v1/profile', {
        profile: {
            ...emptyProfile,
            dateOfBirth: '2010-01-01',
            referenceSex: 'female',
            height: { unit: 'cm', value: 160 },
            weight: { unit: 'kg', value: 90 },
            measuredOn: '2026-11-01',
        },
        expectedRevision: 0,
    });
    assert.equal(
        (await call('GET', '/api/v1/account')).json().needsProfileSetup,
        false,
    );
    const replacement = (
        await call('POST', `/api/v1/checkins/${original.id}/profile`, {
            expectedRevision: 0,
        })
    ).json();
    assert.notEqual(replacement.id, original.id);
    assert.deepEqual(replacement.answers, answersFor(f.release));
    assert.equal(replacement.note, 'Private weekly note');
    assert.equal(replacement.entryDate, original.entryDate);
    assert.equal(replacement.releaseId, original.releaseId);
    assert.equal(
        (
            await call('POST', `/api/v1/checkins/${original.id}/profile`, {
                expectedRevision: 0,
            })
        ).json().id,
        replacement.id,
    );
    const next = (
        await call('POST', `/api/v1/checkins/${replacement.id}/submit`, {
            answers: replacement.answers,
            note: replacement.note,
            expectedRevision: 0,
            idempotencyKey: 'profile-replacement',
        })
    ).json();
    assert.equal(next.reflection.result.body.variant, 'fuller');
    assert.equal(next.reflection.result.profileRevision, 1);
    assert.equal(
        (
            await call(
                'GET',
                `/api/v1/checkins/${original.id}/previews/${submitted.previewId}`,
            )
        ).json().reflection.result.profileRevision,
        0,
    );
    const saved = (
        await call('POST', `/api/v1/checkins/${replacement.id}/save`, {
            previewId: next.previewId,
            idempotencyKey: 'profile-save',
        })
    ).json();
    const retake = (
        await call('POST', '/api/v1/checkins', { retakeId: saved.id })
    ).json();
    assert.equal(
        (
            await call('POST', `/api/v1/checkins/${retake.id}/profile`, {
                expectedRevision: 0,
            })
        ).json().id,
        retake.id,
    );
    await app.close();
    app = await createApp({ root: f.root });
    assert.equal(
        (await call('GET', '/api/v1/account')).json().needsProfileSetup,
        false,
    );
    await call('POST', '/api/v1/auth/signout');
    assert.equal(
        (
            await call('POST', '/api/v1/auth/preview', { mode: 'returning' })
        ).json().needsProfileSetup,
        false,
    );
});

test('returning demo account adopts a guest preview and clears its profile data', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const app = await createApp({ root: f.root });
    t.after(() => app.close());
    const first = await app.inject('/api/v1/account');
    const cookie = first.headers['set-cookie']!.toString().split(';')[0];
    const call = (
        method: 'GET' | 'POST' | 'PUT',
        url: string,
        payload?: object,
    ) =>
        app.inject({
            method,
            url,
            headers: { cookie },
            ...(payload ? { payload } : {}),
        });
    await call('POST', '/api/v1/auth/preview', { mode: 'first' });
    await call('POST', '/api/v1/auth/signout');
    const guestBirthDate = '2011-02-13';
    const profileResponse = await call('PUT', '/api/v1/profile', {
        profile: { ...emptyProfile, dateOfBirth: guestBirthDate },
        expectedRevision: 0,
    });
    assert.equal(profileResponse.statusCode, 200, profileResponse.body);
    const session = (await call('POST', '/api/v1/checkins', {})).json();
    const preview = (
        await call('POST', `/api/v1/checkins/${session.id}/submit`, {
            answers: answersFor(f.release),
            note: 'Guest note',
            expectedRevision: 0,
            idempotencyKey: 'guest-submission',
        })
    ).json();
    assert.equal(
        (
            await call('POST', `/api/v1/checkins/${session.id}/save`, {
                previewId: preview.previewId,
                idempotencyKey: 'guest-save',
            })
        ).statusCode,
        401,
    );
    await call('POST', '/api/v1/auth/preview', { mode: 'returning' });
    const saved = await call('POST', `/api/v1/checkins/${session.id}/save`, {
        previewId: preview.previewId,
        idempotencyKey: 'guest-save',
    });
    assert.equal(saved.statusCode, 200, saved.body);
    const history = (await call('GET', '/api/v1/reflections')).json();
    assert.equal(
        history.items.filter((r: { sample: boolean }) => !r.sample).length,
        1,
    );
    assert.equal(history.items[0].id, saved.json().id);
    assert.equal(
        (
            await call('GET', `/api/v1/reflections/${saved.json().id}/answers`)
        ).json().note,
        'Guest note',
    );
    assert.equal(
        (
            await call('POST', '/api/v1/account/clear', {
                confirm: 'clear-demo-data',
            })
        ).statusCode,
        200,
    );
    assert.ok(
        !(await readFile(join(f.root, '.data/state.json'), 'utf8')).includes(
            guestBirthDate,
        ),
    );
});
test('expired cookies return a typed error and account recovery restores saved history', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    let timestamp = new Date('2026-11-15T03:00:00Z');
    const app = await createApp({ root: f.root, now: () => timestamp });
    t.after(() => app.close());
    const first = await app.inject('/api/v1/account');
    let cookie = first.headers['set-cookie']!.toString().split(';')[0];
    const call = (method: 'GET' | 'POST', url: string, payload?: object) =>
        app.inject({
            method,
            url,
            headers: { cookie },
            ...(payload ? { payload } : {}),
        });
    await call('POST', '/api/v1/auth/preview', { mode: 'first' });
    const session = (await call('POST', '/api/v1/checkins', {})).json();
    const preview = (
        await call('POST', `/api/v1/checkins/${session.id}/submit`, {
            answers: answersFor(f.release),
            note: '',
            expectedRevision: 0,
            idempotencyKey: 'expiry-submission',
        })
    ).json();
    await call('POST', `/api/v1/checkins/${session.id}/save`, {
        previewId: preview.previewId,
        idempotencyKey: 'expiry-save',
    });
    timestamp = new Date('2026-11-17T03:00:00Z');
    const expired = await call('GET', '/api/v1/reflections');
    assert.equal(expired.statusCode, 401);
    assert.equal(expired.json().error.code, 'UNAUTHENTICATED');
    const refreshed = await call('GET', '/api/v1/account');
    cookie = refreshed.headers['set-cookie']!.toString().split(';')[0];
    await call('POST', '/api/v1/auth/preview', { mode: 'returning' });
    assert.equal(
        (await call('GET', '/api/v1/reflections'))
            .json()
            .items.filter((r: { sample: boolean }) => !r.sample).length,
        1,
    );
});
test('a new active release does not change a pinned session, saved week or retake', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const app = await createApp({ root: f.root });
    t.after(() => app.close());
    const first = await app.inject('/api/v1/account');
    const cookie = first.headers['set-cookie']!.toString().split(';')[0];
    const call = (method: 'GET' | 'POST', url: string, payload?: object) =>
        app.inject({
            method,
            url,
            headers: { cookie },
            ...(payload ? { payload } : {}),
        });
    await call('POST', '/api/v1/auth/preview', { mode: 'first' });
    const session = (await call('POST', '/api/v1/checkins', {})).json();
    const secondDraft = join(f.root, 'config/drafts/changed');
    await cp(f.draft, secondDraft, { recursive: true });
    const manifest = JSON.parse(
        await readFile(join(secondDraft, 'manifest.json'), 'utf8'),
    );
    manifest.releaseId = 'miru-weekly-demo-2';
    await writeFile(
        join(secondDraft, 'manifest.json'),
        JSON.stringify(manifest),
    );
    const rules = JSON.parse(
        await readFile(join(secondDraft, 'rules.json'), 'utf8'),
    );
    rules.version = '2';
    for (const dimension of rules.dimensions) {
        dimension.bands[0].max = 60;
        dimension.bands[1].min = 60;
    }
    await writeFile(join(secondDraft, 'rules.json'), JSON.stringify(rules));
    await publishRelease(f.root, secondDraft);
    const answers = f.release.questions.questions.map((question) => ({
        questionId: question.id,
        choiceId: question.choices[2].id,
    }));
    const oldPreview = (
        await call('POST', `/api/v1/checkins/${session.id}/submit`, {
            answers,
            note: '',
            expectedRevision: 0,
            idempotencyKey: 'pinned-submit',
        })
    ).json();
    assert.equal(oldPreview.reflection.result.releaseId, 'miru-weekly-demo-1');
    assert.equal(oldPreview.reflection.result.code, 'RPTE');
    const saved = (
        await call('POST', `/api/v1/checkins/${session.id}/save`, {
            previewId: oldPreview.previewId,
            idempotencyKey: 'pinned-save',
        })
    ).json();
    const retake = (
        await call('POST', '/api/v1/checkins', { retakeId: saved.id })
    ).json();
    assert.equal(retake.releaseId, 'miru-weekly-demo-1');
    const other = await app.inject('/api/v1/account');
    const otherCookie = other.headers['set-cookie']!.toString().split(';')[0];
    const fresh = (
        await app.inject({
            method: 'POST',
            url: '/api/v1/checkins',
            headers: { cookie: otherCookie },
            payload: {},
        })
    ).json();
    assert.equal(fresh.releaseId, 'miru-weekly-demo-2');
    const freshPreview = (
        await app.inject({
            method: 'POST',
            url: `/api/v1/checkins/${fresh.id}/submit`,
            headers: { cookie: otherCookie },
            payload: {
                answers,
                note: '',
                expectedRevision: 0,
                idempotencyKey: 'fresh-submit',
            },
        })
    ).json();
    assert.equal(freshPreview.reflection.result.code, 'SLCD');
    assert.deepEqual(
        (await call('GET', `/api/v1/reflections/${saved.id}`)).json(),
        saved,
    );
});
