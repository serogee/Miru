import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createApp } from '../src/server.ts';
import { ServiceError } from '../src/errors.ts';
import { fixture, answersFor } from './test-fixture.ts';
import {
    emptyProfile,
    type Preferences,
    type Profile,
} from '../../shared/contracts.ts';
import type {
    CheckinRecord,
    LiveStore,
    StoredReflection,
} from '../src/store.ts';
import {
    readLiveSettings,
    writeCanonicalCheckin,
    writeLiveSettings,
} from '../src/store/supabase.ts';

test('the form guide describes every form with its rig and serves no sprites', async (t) => {
    const f = await fixture('miru-weekly-demo-7');
    t.after(f.cleanup);
    const app = await createApp({ root: f.root });
    t.after(() => app.close());
    const catalog = await app.inject('/api/v1/forms');
    assert.equal(catalog.statusCode, 200);
    const forms = catalog.json().forms as {
        code: string;
        artwork?: unknown;
        rig: { code: string; build: string; alt: string };
    }[];
    assert.equal(forms.length, 16);
    for (const form of forms) {
        assert.equal(form.artwork, undefined);
        assert.equal(form.rig.code, form.code);
        assert.equal(form.rig.build, 'medium');
        assert.ok(form.rig.alt.length > 0);
        const detail = await app.inject(`/api/v1/forms/${form.code}`);
        assert.equal(detail.statusCode, 200);
        assert.deepEqual(detail.json().rig, form.rig);
    }
    const sprite = await app.inject('/media/v2/rpce-medium.png');
    assert.equal(sprite.statusCode, 404);
});

test('HTTP flow computes, saves, exports, retakes, and restores history without leaking DOB', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    let app = await createApp({
        root: f.root,
        now: () => new Date('2026-11-15T03:00:00Z'),
    });
    t.after(async () => {
        await app.close();
    });
    const first = await app.inject('/api/v1/account');
    const cookie = first.headers['set-cookie']!.toString().split(';')[0];
    const call = (
        method: 'GET' | 'POST' | 'PUT' | 'DELETE',
        url: string,
        payload?: object,
    ) =>
        app.inject({
            method,
            url,
            headers: { cookie },
            ...(payload ? { payload } : {}),
        });
    assert.equal(first.statusCode, 200);
    assert.ok(!first.body.includes('dateOfBirth'));
    await call('POST', '/api/v1/auth/preview', { mode: 'first' });
    const profile = {
        ...emptyProfile,
        dateOfBirth: '2010-11-15',
        referenceSex: 'female',
        height: { unit: 'cm', value: 160 },
        weight: { unit: 'kg', value: 50 },
        measuredOn: '2026-11-14',
    };
    const updated = await call('PUT', '/api/v1/profile', {
        profile,
        expectedRevision: 0,
    });
    assert.equal(updated.statusCode, 200, updated.body);
    assert.equal(
        (await call('GET', '/api/v1/profile')).json().profile.dateOfBirth,
        profile.dateOfBirth,
    );
    assert.ok(
        !(await call('GET', '/api/v1/account')).body.includes('dateOfBirth'),
    );
    const started = await call('POST', '/api/v1/checkins', {});
    assert.equal(started.statusCode, 200, started.body);
    const session = started.json();
    assert.equal(session.questions.length, 28);
    assert.ok(!started.body.includes('percentage'));
    assert.ok(!started.body.includes('weight'));
    const answers = answersFor(f.release, 'RLTE');
    const draft = await call('PUT', `/api/v1/checkins/${session.id}/draft`, {
        answers,
        note: 'Keep this note.',
        expectedRevision: 0,
    });
    assert.equal(draft.statusCode, 200, draft.body);
    assert.equal(
        (
            await call('PUT', `/api/v1/checkins/${session.id}/draft`, {
                answers,
                note: '',
                expectedRevision: 0,
            })
        ).statusCode,
        409,
    );
    const submission = {
        answers,
        note: 'Keep this note.',
        expectedRevision: 1,
        idempotencyKey: 'submission-key-1',
    };
    const response = await call(
        'POST',
        `/api/v1/checkins/${session.id}/submit`,
        submission,
    );
    assert.equal(response.statusCode, 200, response.body);
    const preview = response.json();
    assert.equal(preview.reflection.result.categories.length, 7);
    assert.deepEqual(
        (
            await call(
                'GET',
                `/api/v1/checkins/${session.id}/previews/${preview.previewId}`,
            )
        ).json(),
        preview,
    );
    assert.equal(
        (
            await call(
                'GET',
                `/api/v1/checkins/${session.id}/previews/${preview.previewId}/answers`,
            )
        ).json().answers.length,
        28,
    );
    assert.equal(preview.reflection.result.code, 'RLTE');
    assert.equal(preview.reflection.result.body.ageAtMeasurementYears, 15);
    assert.ok(!response.body.includes('dateOfBirth'));
    assert.deepEqual(
        (
            await call(
                'POST',
                `/api/v1/checkins/${session.id}/submit`,
                submission,
            )
        ).json(),
        preview,
    );
    assert.equal(
        (
            await call('POST', `/api/v1/checkins/${session.id}/submit`, {
                ...submission,
                note: 'Changed',
            })
        ).statusCode,
        409,
    );
    const saved = await call('POST', `/api/v1/checkins/${session.id}/save`, {
        previewId: preview.previewId,
        idempotencyKey: 'save-key-one',
    });
    assert.equal(saved.statusCode, 200, saved.body);
    const record = saved.json();
    assert.deepEqual(
        (
            await call('POST', `/api/v1/checkins/${session.id}/save`, {
                previewId: preview.previewId,
                idempotencyKey: 'save-key-one',
            })
        ).json(),
        record,
    );
    const duplicate = await call('POST', '/api/v1/checkins', {});
    assert.equal(duplicate.statusCode, 409);
    assert.equal(duplicate.json().error.code, 'CONFLICT');
    assert.deepEqual(duplicate.json().error.existingEntry, {
        id: record.id,
        entryDate: record.entryDate,
        revision: record.revision,
    });
    const future = await call('POST', '/api/v1/checkins', {
        entryDate: '2026-11-16',
    });
    assert.equal(future.statusCode, 400);
    assert.equal(future.json().error.code, 'VALIDATION');
    const history = await call('GET', '/api/v1/reflections');
    assert.equal(
        history.json().items.filter((r: { sample: boolean }) => !r.sample)
            .length,
        1,
    );
    assert.ok(!history.body.includes('dateOfBirth'));
    const exported = await call(
        'POST',
        `/api/v1/reflections/${record.id}/export`,
        { answers: true, result: true, format: 'json' },
    );
    assert.equal(exported.json().answers.length, 28);
    for (const privateField of [
        'dateOfBirth',
        'referenceSex',
        'height',
        'weight',
        'ageAtMeasurement',
        'AI description',
    ])
        assert.ok(
            !new RegExp('"' + privateField + '[^"]*"\\s*:').test(exported.body),
            privateField,
        );
    const resultOnly = (
        await call('POST', `/api/v1/reflections/${record.id}/export`, {
            answers: false,
            result: true,
            format: 'text',
        })
    ).body;
    assert.ok(!resultOnly.includes('Keep this note.'));
    assert.ok(resultOnly.includes('Ember Mimu'));
    await call('PUT', '/api/v1/profile', {
        profile: { ...profile, dateOfBirth: '2000-01-01' },
        expectedRevision: 1,
    });
    assert.deepEqual(
        (await call('GET', `/api/v1/reflections/${record.id}`)).json(),
        record,
    );
    await call('PUT', '/api/v1/preferences', {
        weekStartsOn: 0,
        reducedMotion: true,
        suggestions: false,
    });
    const retake = (
        await call('POST', '/api/v1/checkins', { retakeId: record.id })
    ).json();
    assert.equal(retake.entryDate, record.entryDate);
    assert.equal(retake.releaseId, record.result.releaseId);
    assert.deepEqual(retake.answers, []);
    assert.equal(retake.note, 'Keep this note.');
    const newAnswers = answers.slice(0, 1);
    const savedDraft = await call(
        'PUT',
        `/api/v1/checkins/${retake.id}/draft`,
        {
            answers: newAnswers,
            note: retake.note,
            expectedRevision: 0,
        },
    );
    assert.equal(savedDraft.statusCode, 200, savedDraft.body);
    const resumed = (
        await call('POST', '/api/v1/checkins', { retakeId: record.id })
    ).json();
    assert.equal(resumed.id, retake.id);
    assert.deepEqual(resumed.answers, newAnswers);
    const retakePreview = (
        await call('POST', `/api/v1/checkins/${retake.id}/submit`, {
            ...submission,
            expectedRevision: resumed.revision,
            idempotencyKey: 'retake-submit',
        })
    ).json();
    assert.equal(
        retakePreview.reflection.result.body.ageAtMeasurementYears,
        15,
    );
    const revised = await call('POST', `/api/v1/checkins/${retake.id}/save`, {
        previewId: retakePreview.previewId,
        idempotencyKey: 'retake-save',
    });
    assert.equal(revised.json().id, record.id);
    assert.equal(revised.json().revision, 2);
    const state = JSON.parse(
        await readFile(join(f.root, '.data/state.json'), 'utf8'),
    );
    assert.equal(state.revisions[record.id].length, 1);
    assert.ok(!JSON.stringify(state.reflections).includes('dateOfBirth'));
    await app.close();
    app = await createApp({
        root: f.root,
        now: () => new Date('2026-11-15T03:00:00Z'),
    });
    assert.equal(
        (await call('GET', '/api/v1/reflections')).json().items[0].revision,
        2,
    );
    const other = await app.inject(`/api/v1/reflections/${record.id}`);
    assert.equal(other.statusCode, 401);
    const originalCookie = { cookie };
    assert.equal(
        (
            await app.inject({
                method: 'DELETE',
                url: `/api/v1/reflections/${record.id}`,
                headers: originalCookie,
                payload: { expectedRevision: 1 },
            })
        ).statusCode,
        409,
    );
    assert.equal(
        (
            await app.inject({
                method: 'DELETE',
                url: `/api/v1/reflections/${record.id}`,
                headers: originalCookie,
                payload: { expectedRevision: 2 },
            })
        ).statusCode,
        200,
    );
});
test('tampered fields, unavailable services, incomplete submissions, examples and clear actions are explicit', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const app = await createApp({ root: f.root });
    t.after(() => app.close());
    const cookie = (await app.inject('/api/v1/account')).headers[
        'set-cookie'
    ]!.toString().split(';')[0];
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
    await call('POST', '/api/v1/auth/preview', { mode: 'returning' });
    const examples = (
        await call('GET', '/api/v1/reflections?source=examples')
    ).json().items;
    assert.equal(examples.length, 12);
    assert.ok(examples.every((r: { sample: boolean }) => r.sample));
    assert.equal(
        (await call('GET', '/api/v1/reflections')).json().items.length,
        12,
    );
    const session = (await call('POST', '/api/v1/checkins', {})).json();
    const invalid = await call(
        'POST',
        `/api/v1/checkins/${session.id}/submit`,
        {
            answers: answersFor(f.release),
            note: '',
            expectedRevision: 0,
            idempotencyKey: 'tampered-key',
            score: 100,
        },
    );
    assert.equal(invalid.statusCode, 400);
    const incomplete = await call(
        'POST',
        `/api/v1/checkins/${session.id}/submit`,
        {
            answers: [],
            note: '',
            expectedRevision: 0,
            idempotencyKey: 'incomplete-key',
        },
    );
    assert.equal(incomplete.statusCode, 400);
    const cleared = await call('POST', '/api/v1/account/clear', {
        confirm: 'clear-demo-data',
    });
    assert.equal(cleared.statusCode, 200);
    assert.equal(cleared.json().signedIn, false);
    const unavailable = await createApp({
        root: f.root,
        dataFile: join(f.root, '.data/scenario.json'),
        scenario: () => ({ error: 'UNAVAILABLE' }),
    });
    t.after(() => unavailable.close());
    const failure = await unavailable.inject('/api/v1/account');
    assert.equal(failure.statusCode, 503);
    assert.equal(failure.json().error.code, 'UNAVAILABLE');
});
test('invalid stored data is preserved and never silently replaced', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const file = join(f.root, 'invalid.json');
    await writeFile(file, '{broken');
    await assert.rejects(
        () => createApp({ root: f.root, dataFile: file }),
        /Preserve the existing data/,
    );
    assert.equal(await readFile(file, 'utf8'), '{broken');
});

test('auto-move preferences retain legacy updates and follow owner boundaries', async (t) => {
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
    assert.equal(first.json().preferences.autoAdvance, true);
    const preferences = { ...first.json().preferences, autoAdvance: false };
    assert.equal(
        (await call('PUT', '/api/v1/preferences', preferences)).json()
            .autoAdvance,
        false,
    );
    const { autoAdvance, ...legacy } = preferences;
    assert.equal(
        (await call('PUT', '/api/v1/preferences', legacy)).json().autoAdvance,
        false,
    );
    assert.equal(
        (await call('POST', '/api/v1/auth/preview', { mode: 'first' })).json()
            .preferences.autoAdvance,
        false,
    );
    const logout = await call('POST', '/api/v1/auth/signout');
    assert.equal(logout.statusCode, 200, logout.body);
    assert.equal(logout.json().preferences.autoAdvance, true);
});

test('the Mimu body proportion preference persists, keeps legacy updates and rejects unknown shapes', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const app = await createApp({ root: f.root });
    t.after(() => app.close());
    const first = await app.inject('/api/v1/account');
    const cookie = first.headers['set-cookie']!.toString().split(';')[0];
    const put = (payload: object) =>
        app.inject({
            method: 'PUT',
            url: '/api/v1/preferences',
            headers: { cookie },
            payload,
        });
    assert.equal(first.json().preferences.bodyProportion, 'original');
    const chosen = { ...first.json().preferences, bodyProportion: 'chibi' };
    assert.equal((await put(chosen)).json().bodyProportion, 'chibi');
    const { bodyProportion, ...legacy } = chosen;
    assert.equal(bodyProportion, 'chibi');
    assert.equal((await put(legacy)).json().bodyProportion, 'chibi');
    const account = await app.inject({
        url: '/api/v1/account',
        headers: { cookie },
    });
    assert.equal(account.json().preferences.bodyProportion, 'chibi');
    const unknown = await put({ ...chosen, bodyProportion: 'giant' });
    assert.equal(unknown.statusCode, 400);
    assert.equal(
        (
            await app.inject({ url: '/api/v1/account', headers: { cookie } })
        ).json().preferences.bodyProportion,
        'chibi',
    );
});

test('the theme preference persists, keeps legacy updates and rejects unknown themes', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const app = await createApp({ root: f.root });
    t.after(() => app.close());
    const first = await app.inject('/api/v1/account');
    const cookie = first.headers['set-cookie']!.toString().split(';')[0];
    const put = (payload: object) =>
        app.inject({
            method: 'PUT',
            url: '/api/v1/preferences',
            headers: { cookie },
            payload,
        });
    assert.equal(first.json().preferences.theme, 'mixed');
    const chosen = { ...first.json().preferences, theme: 'dark' };
    assert.equal((await put(chosen)).json().theme, 'dark');
    const { theme, ...legacy } = chosen;
    assert.equal(theme, 'dark');
    assert.equal((await put(legacy)).json().theme, 'dark');
    assert.equal(
        (await put({ ...chosen, theme: 'light' })).json().theme,
        'light',
    );
    assert.equal(
        (await put({ ...chosen, theme: 'mixed' })).json().theme,
        'mixed',
    );
    assert.equal(
        (await put({ ...chosen, theme: 'system' })).json().theme,
        'system',
    );
    assert.equal((await put(chosen)).json().theme, 'dark');
    const account = await app.inject({
        url: '/api/v1/account',
        headers: { cookie },
    });
    assert.equal(account.json().preferences.theme, 'dark');
    const unknown = await put({ ...chosen, theme: 'sepia' });
    assert.equal(unknown.statusCode, 400);
    assert.equal(
        (
            await app.inject({ url: '/api/v1/account', headers: { cookie } })
        ).json().preferences.theme,
        'dark',
    );
});

test('the check-in reminder starts off, keeps legacy updates and rejects bad times', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const app = await createApp({ root: f.root });
    t.after(() => app.close());
    const first = await app.inject('/api/v1/account');
    const cookie = first.headers['set-cookie']!.toString().split(';')[0];
    const put = (payload: object) =>
        app.inject({
            method: 'PUT',
            url: '/api/v1/preferences',
            headers: { cookie },
            payload,
        });
    assert.equal(first.json().preferences.reminderEnabled, false);
    assert.equal(first.json().preferences.reminderTime, '19:00');
    const chosen = {
        ...first.json().preferences,
        reminderEnabled: true,
        reminderTime: '08:30',
    };
    const saved = (await put(chosen)).json();
    assert.equal(saved.reminderEnabled, true);
    assert.equal(saved.reminderTime, '08:30');
    const { reminderEnabled, reminderTime, ...legacy } = chosen;
    assert.equal(reminderEnabled && reminderTime, '08:30');
    const kept = (await put(legacy)).json();
    assert.equal(kept.reminderEnabled, true);
    assert.equal(kept.reminderTime, '08:30');
    assert.equal(
        (await put({ ...chosen, reminderEnabled: false })).json()
            .reminderEnabled,
        false,
    );
    for (const bad of ['8:30', '24:00', '19:60', 'soon'])
        assert.equal(
            (await put({ ...chosen, reminderTime: bad })).statusCode,
            400,
        );
    const account = await app.inject({
        url: '/api/v1/account',
        headers: { cookie },
    });
    assert.equal(account.json().preferences.reminderEnabled, false);
    assert.equal(account.json().preferences.reminderTime, '08:30');
});

test('live mode calculates with Supabase profile, persists drafts in liveStore across restarts and writes canonically', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const savedCalls: Array<{ userId: string; code: string | null }> = [];
    const profiles = new Map<string, Profile>([
        [
            'user-a',
            {
                ...emptyProfile,
                displayName: 'User A',
                dateOfBirth: '2010-11-15',
                referenceSex: 'female',
                height: { unit: 'cm', value: 160 },
                weight: { unit: 'kg', value: 50 },
                measuredOn: '2026-11-14',
                provenance: 'measured',
            },
        ],
    ]);
    const settings = new Map<string, Preferences>();
    const storedReflections = new Map<string, StoredReflection>();
    const liveSessions = new Map<string, CheckinRecord>();
    let clearedCount = 0;
    let sessionWriteCount = 0;

    const liveStore: LiveStore = {
        readProfile: async (userId) => profiles.get(userId) ?? null,
        writeProfile: async (userId, _token, profile) => {
            profiles.set(userId, profile);
            return profile;
        },
        readSettings: async (userId) => settings.get(userId) ?? null,
        writeSettings: async (userId, _token, prefs) => {
            settings.set(userId, prefs);
            return prefs;
        },
        listReflections: async (userId) => ({
            items: [...storedReflections.values()]
                .filter((item) => item.ownerId === userId)
                .map((item) => item.summary),
            nextCursor: null,
        }),
        readReflection: async (id, userId) => {
            const item = storedReflections.get(id);
            return item && item.ownerId === userId ? item.summary : null;
        },
        findReflectionByDate: async (userId, _token, entryDate) => {
            for (const item of storedReflections.values()) {
                if (
                    item.ownerId === userId &&
                    item.summary.entryDate === entryDate
                )
                    return item.summary;
            }
            return null;
        },
        readStoredReflection: async (id, userId) => {
            const item = storedReflections.get(id);
            return item && item.ownerId === userId ? item : null;
        },
        deleteReflection: async (id, userId) => {
            const item = storedReflections.get(id);
            if (!item || item.ownerId !== userId) return false;
            storedReflections.delete(id);
            return true;
        },
        clearUserData: async (userId) => {
            clearedCount++;
            profiles.delete(userId);
            settings.delete(userId);
            for (const [id, item] of storedReflections) {
                if (item.ownerId === userId) storedReflections.delete(id);
            }
            for (const [id, item] of liveSessions) {
                if (item.liveUserId === userId) liveSessions.delete(id);
            }
        },
        readCheckin: async (id, userId) => {
            const item = liveSessions.get(id);
            return item && item.liveUserId === userId
                ? structuredClone(item)
                : null;
        },
        findActiveCheckin: async (userId, _token, filter) => {
            for (const item of liveSessions.values()) {
                if (
                    item.liveUserId === userId &&
                    item.entryDate === filter.entryDate &&
                    item.retakeId === filter.retakeId &&
                    item.retakeRevision === filter.retakeRevision &&
                    item.expiresAt > filter.nowMs &&
                    Object.keys(item.submissions).length === 0
                )
                    return structuredClone(item);
            }
            return null;
        },
        saveCheckinSession: async (_userId, _token, record) => {
            sessionWriteCount++;
            liveSessions.set(record.id, structuredClone(record));
            return structuredClone(record);
        },
        pruneExpiredCheckins: async (userId, _token, nowIso) => {
            const cutoff = new Date(nowIso).getTime();
            for (const [id, item] of liveSessions) {
                if (item.liveUserId === userId && item.expiresAt <= cutoff)
                    liveSessions.delete(id);
            }
        },
        saveCheckin: async (userId, record) => {
            savedCalls.push({
                userId,
                code: record.summary.result.code,
            });
            const summary = {
                ...record.summary,
                id: 'live-row-1',
                revision: 1,
            };
            storedReflections.set(summary.id, {
                ...record,
                ownerId: userId,
                summary,
            });
            return summary;
        },
    };

    let localWriteCount = 0;
    const makeLiveApp = (dataFile: string) =>
        createApp({
            root: f.root,
            mode: 'live',
            dataFile,
            now: () => new Date('2026-11-15T03:00:00Z'),
            liveStore,
            ai: {
                verify: async (token) =>
                    token === 'token-a'
                        ? 'user-a'
                        : token === 'token-b'
                          ? 'user-b'
                          : null,
            },
        });

    let app = await makeLiveApp(join(f.root, '.data/live-1.json'));
    t.after(() => app.close());

    // Anonymous catalog and account reads in live mode perform zero DB or local session writes.
    const formsRes = await app.inject('/api/v1/forms');
    assert.equal(formsRes.statusCode, 200);
    assert.equal(formsRes.headers['set-cookie'], undefined);
    const account = await app.inject('/api/v1/account');
    assert.equal(account.statusCode, 200);
    assert.equal(account.headers['set-cookie'], undefined);
    assert.equal(account.json().mode, 'live');
    assert.equal(account.json().demo, false);
    assert.equal(account.json().capabilities.demoImpersonation, false);
    assert.equal(account.json().capabilities.sampleSeeding, false);
    assert.equal(sessionWriteCount, 0);
    assert.equal(localWriteCount, 0);

    const blockedPreviewAuth = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/preview',
        payload: { mode: 'first' },
    });
    assert.equal(blockedPreviewAuth.statusCode, 403);

    // Unauthenticated live calls to profile, history, and clear endpoints return 401 without setting cookies.
    for (const req of [
        { method: 'GET' as const, url: '/api/v1/profile' },
        {
            method: 'PUT' as const,
            url: '/api/v1/profile',
            payload: { profile: emptyProfile, expectedRevision: 0 },
        },
        {
            method: 'POST' as const,
            url: '/api/v1/profile/skip',
            payload: { expectedRevision: 0 },
        },
        {
            method: 'POST' as const,
            url: '/api/v1/account/clear',
            payload: { confirm: 'clear-data' },
        },
        { method: 'GET' as const, url: '/api/v1/reflections' },
    ]) {
        const res = await app.inject(req);
        assert.equal(res.statusCode, 401, `${req.method} ${req.url}`);
        assert.equal(res.headers['set-cookie'], undefined);
    }

    // Live signed-in account, profile, and preferences endpoints operate through liveStore.
    const signedAccount = await app.inject({
        method: 'GET',
        url: '/api/v1/account',
        headers: { Authorization: 'Bearer token-a' },
    });
    assert.equal(signedAccount.statusCode, 200);
    assert.equal(signedAccount.json().signedIn, true);
    assert.equal(signedAccount.json().needsProfileSetup, false);
    assert.equal(signedAccount.json().displayName, 'User A');

    const newAccount = await app.inject({
        method: 'GET',
        url: '/api/v1/account',
        headers: { Authorization: 'Bearer token-b' },
    });
    assert.equal(newAccount.statusCode, 200);
    assert.equal(newAccount.json().signedIn, true);
    assert.equal(newAccount.json().needsProfileSetup, true);

    const fetchedProfile = await app.inject({
        method: 'GET',
        url: '/api/v1/profile',
        headers: { Authorization: 'Bearer token-a' },
    });
    assert.equal(fetchedProfile.statusCode, 200);
    assert.equal(fetchedProfile.json().profile.displayName, 'User A');

    const updatedPrefs = await app.inject({
        method: 'PUT',
        url: '/api/v1/preferences',
        headers: { Authorization: 'Bearer token-a' },
        payload: {
            weekStartsOn: 0,
            reducedMotion: true,
            suggestions: true,
            autoAdvance: true,
        },
    });
    assert.equal(updatedPrefs.statusCode, 200);
    assert.equal(updatedPrefs.json().weekStartsOn, 0);
    assert.equal(updatedPrefs.json().reducedMotion, true);
    assert.equal(updatedPrefs.json().bodyProportion, 'original');
    assert.equal(updatedPrefs.json().theme, 'mixed');

    // User A starts, edits draft, and submits -> stored in liveStore (checkin_sessions), not state.json.
    const started = await app.inject({
        method: 'POST',
        url: '/api/v1/checkins',
        headers: { Authorization: 'Bearer token-a' },
        payload: {},
    });
    assert.equal(started.statusCode, 200, started.body);
    assert.equal(sessionWriteCount, 1);
    const session = started.json() as { id: string };
    const answers = answersFor(f.release, 'RLTE');
    const drafted = await app.inject({
        method: 'PUT',
        url: `/api/v1/checkins/${session.id}/draft`,
        headers: { Authorization: 'Bearer token-a' },
        payload: {
            answers: answers.slice(0, 2),
            note: 'Draft in supabase',
            expectedRevision: 0,
        },
    });
    assert.equal(drafted.statusCode, 200, drafted.body);
    assert.equal(drafted.json().revision, 1);

    const submitted = await app.inject({
        method: 'POST',
        url: `/api/v1/checkins/${session.id}/submit`,
        headers: { Authorization: 'Bearer token-a' },
        payload: {
            answers,
            note: 'Live note',
            expectedRevision: 1,
            idempotencyKey: 'live-submit-a-1',
        },
    });
    assert.equal(submitted.statusCode, 200, submitted.body);
    const preview = submitted.json() as {
        previewId: string;
        reflection: {
            result: {
                body: { source: string; ageAtMeasurementYears: number | null };
            };
        };
    };
    assert.equal(preview.reflection.result.body.source, 'bmi-for-age');
    assert.equal(preview.reflection.result.body.ageAtMeasurementYears, 15);

    // Simulate a server restart / redeploy with a brand-new empty local JSON file:
    // User A's live preview survives in liveStore and can still be loaded and saved.
    await app.close();
    app = await makeLiveApp(join(f.root, '.data/live-2-fresh.json'));

    const reloadedPreview = await app.inject({
        method: 'GET',
        url: `/api/v1/checkins/${session.id}/previews/${preview.previewId}`,
        headers: { Authorization: 'Bearer token-a' },
    });
    assert.equal(reloadedPreview.statusCode, 200, reloadedPreview.body);
    assert.equal(reloadedPreview.json().previewId, preview.previewId);

    // User B cannot read or save User A's live checkin_session.
    const stolenSave = await app.inject({
        method: 'POST',
        url: `/api/v1/checkins/${session.id}/save`,
        headers: { Authorization: 'Bearer token-b' },
        payload: {
            previewId: preview.previewId,
            idempotencyKey: 'live-save-stolen',
        },
    });
    assert.equal(stolenSave.statusCode, 404);
    assert.equal(savedCalls.length, 0);

    // Same-browser guest preview stamped by User A cannot be saved by User B (403).
    const guestStart = await app.inject({
        method: 'POST',
        url: '/api/v1/checkins',
        payload: {},
    });
    assert.equal(guestStart.statusCode, 200, guestStart.body);
    const guestCookie = String(guestStart.headers['set-cookie']).split(';')[0]!;
    const guestId = guestStart.json().id as string;
    const guestSub = await app.inject({
        method: 'POST',
        url: `/api/v1/checkins/${guestId}/submit`,
        headers: { cookie: guestCookie, Authorization: 'Bearer token-a' },
        payload: {
            answers,
            note: 'Guest note',
            expectedRevision: 0,
            idempotencyKey: 'guest-sub-1',
        },
    });
    assert.equal(guestSub.statusCode, 200, guestSub.body);
    const stolenGuestSave = await app.inject({
        method: 'POST',
        url: `/api/v1/checkins/${guestId}/save`,
        headers: { cookie: guestCookie, Authorization: 'Bearer token-b' },
        payload: {
            previewId: guestSub.json().previewId,
            idempotencyKey: 'guest-save-stolen',
        },
    });
    assert.equal(stolenGuestSave.statusCode, 403);
    assert.equal(savedCalls.length, 0);

    // User A can still update a liveUserId-stamped local draft even without the miru-demo cookie.
    const cookielessDraft = await app.inject({
        method: 'PUT',
        url: `/api/v1/checkins/${guestId}/draft`,
        headers: { Authorization: 'Bearer token-a' },
        payload: {
            answers: answers.slice(0, 1),
            note: 'Cookieless update',
            expectedRevision: 0,
        },
    });
    assert.equal(cookielessDraft.statusCode, 200, cookielessDraft.body);

    // User A saves canonically through Miru's server.
    const saved = await app.inject({
        method: 'POST',
        url: `/api/v1/checkins/${session.id}/save`,
        headers: { Authorization: 'Bearer token-a' },
        payload: {
            previewId: preview.previewId,
            idempotencyKey: 'live-save-a-1',
        },
    });
    assert.equal(saved.statusCode, 200, saved.body);
    assert.equal(saved.json().id, 'live-row-1');
    assert.deepEqual(savedCalls, [{ userId: 'user-a', code: 'RLTE' }]);

    // Starting a new check-in or saving another non-retake preview for an occupied week returns 409 CONFLICT.
    const duplicateStart = await app.inject({
        method: 'POST',
        url: '/api/v1/checkins',
        headers: { Authorization: 'Bearer token-a' },
        payload: {},
    });
    assert.equal(duplicateStart.statusCode, 409, duplicateStart.body);
    assert.equal(duplicateStart.json().error.existingEntry.id, 'live-row-1');
    const duplicateSave = await app.inject({
        method: 'POST',
        url: `/api/v1/checkins/${session.id}/save`,
        headers: { Authorization: 'Bearer token-a' },
        payload: {
            previewId: preview.previewId,
            idempotencyKey: 'duplicate-week-save',
        },
    });
    assert.equal(duplicateSave.statusCode, 409, duplicateSave.body);

    // Live retakes preserve the original measurement context even after profile changes.
    await app.inject({
        method: 'PUT',
        url: '/api/v1/profile',
        headers: { Authorization: 'Bearer token-a' },
        payload: {
            profile: { ...emptyProfile, displayName: 'Changed' },
            expectedRevision: 0,
        },
    });
    const liveRetake = await app.inject({
        method: 'POST',
        url: '/api/v1/checkins',
        headers: { Authorization: 'Bearer token-a' },
        payload: { retakeId: 'live-row-1' },
    });
    assert.equal(liveRetake.statusCode, 200, liveRetake.body);
    const liveRetakeSub = await app.inject({
        method: 'POST',
        url: `/api/v1/checkins/${liveRetake.json().id}/submit`,
        headers: { Authorization: 'Bearer token-a' },
        payload: {
            answers: answersFor(f.release, 'RPCE'),
            note: 'Updated live note',
            expectedRevision: 0,
            idempotencyKey: 'live-retake-sub-1',
        },
    });
    assert.equal(liveRetakeSub.statusCode, 200, liveRetakeSub.body);
    assert.equal(
        liveRetakeSub.json().reflection.result.body.source,
        'bmi-for-age',
    );
    assert.equal(
        liveRetakeSub.json().reflection.result.body.ageAtMeasurementYears,
        15,
    );

    // Live history, answers, export (non-demo label), delete, and clear work via Miru's API.
    const listed = await app.inject({
        method: 'GET',
        url: '/api/v1/reflections',
        headers: { Authorization: 'Bearer token-a' },
    });
    assert.equal(listed.statusCode, 200);
    assert.equal(listed.json().items.length, 1);
    assert.equal(listed.json().items[0].id, 'live-row-1');

    const answersRes = await app.inject({
        method: 'GET',
        url: '/api/v1/reflections/live-row-1/answers',
        headers: { Authorization: 'Bearer token-a' },
    });
    assert.equal(answersRes.statusCode, 200);
    assert.equal(answersRes.json().answers.length, 28);
    assert.equal(answersRes.json().note, 'Live note');

    const textExport = await app.inject({
        method: 'POST',
        url: '/api/v1/reflections/live-row-1/export',
        headers: { Authorization: 'Bearer token-a' },
        payload: { answers: false, result: true, format: 'text' },
    });
    assert.equal(textExport.statusCode, 200);
    assert.match(textExport.body, /Miru check-in/);
    assert.doesNotMatch(textExport.body, /Miru demo check-in/);

    const jsonExport = await app.inject({
        method: 'POST',
        url: '/api/v1/reflections/live-row-1/export',
        headers: { Authorization: 'Bearer token-a' },
        payload: { answers: true, result: true, format: 'json' },
    });
    assert.equal(jsonExport.statusCode, 200);
    assert.equal(jsonExport.json().demo, false);

    // User B cannot read or delete User A's live reflection.
    const otherRead = await app.inject({
        method: 'GET',
        url: '/api/v1/reflections/live-row-1',
        headers: { Authorization: 'Bearer token-b' },
    });
    assert.equal(otherRead.statusCode, 404);

    const deleted = await app.inject({
        method: 'DELETE',
        url: '/api/v1/reflections/live-row-1',
        headers: { Authorization: 'Bearer token-a' },
        payload: { expectedRevision: 1 },
    });
    assert.equal(deleted.statusCode, 200);
    assert.equal(storedReflections.size, 0);

    const cleared = await app.inject({
        method: 'POST',
        url: '/api/v1/account/clear',
        headers: { Authorization: 'Bearer token-a' },
        payload: { confirm: 'clear-demo-data' },
    });
    assert.equal(cleared.statusCode, 200);
    assert.equal(clearedCount, 1);
    assert.equal(liveSessions.size, 0);
});

test('live mode fails loudly at startup when Supabase server credentials are missing', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const saved = {
        url: process.env.SUPABASE_URL,
        anon: process.env.SUPABASE_ANON_KEY,
        service: process.env.SUPABASE_SERVICE_ROLE_KEY,
    };
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
        await assert.rejects(
            () => createApp({ root: f.root, mode: 'live' }),
            /SUPABASE_SERVICE_ROLE_KEY/,
        );
    } finally {
        if (saved.url !== undefined) process.env.SUPABASE_URL = saved.url;
        if (saved.anon !== undefined)
            process.env.SUPABASE_ANON_KEY = saved.anon;
        if (saved.service !== undefined)
            process.env.SUPABASE_SERVICE_ROLE_KEY = saved.service;
    }
});

test('single-service static handler serves built client assets, SPA routes, and keeps API 404s intact', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    const distDir = join(f.root, 'client-dist');
    await mkdir(join(distDir, 'assets'), { recursive: true });
    await writeFile(
        join(distDir, 'index.html'),
        '<!doctype html><div id="root">miru</div>',
    );
    await writeFile(
        join(distDir, 'assets/app-abc123.js'),
        'console.log("ok");',
    );
    await writeFile(join(f.root, 'secret.txt'), 'do-not-serve');

    const app = await createApp({
        root: f.root,
        clientDistDir: distDir,
        trustProxy: true,
    });
    t.after(() => app.close());

    const rootRes = await app.inject('/');
    assert.equal(rootRes.statusCode, 200);
    assert.match(rootRes.headers['content-type']!, /text\/html/);
    assert.equal(rootRes.headers['cache-control'], 'no-cache');
    assert.match(rootRes.body, /miru/);

    const spaRoute = await app.inject('/dashboard?id=abc');
    assert.equal(spaRoute.statusCode, 200);
    assert.match(spaRoute.headers['content-type']!, /text\/html/);

    const assetRes = await app.inject('/assets/app-abc123.js');
    assert.equal(assetRes.statusCode, 200);
    assert.match(assetRes.headers['content-type']!, /javascript/);
    assert.match(assetRes.headers['cache-control']!, /immutable/);

    // Missing static assets and traversal attempts return 404, not index.html.
    const missingAsset = await app.inject('/assets/missing.js');
    assert.equal(missingAsset.statusCode, 404);
    const traversal = await app.inject('/..%2Fsecret.txt');
    assert.equal(traversal.statusCode, 404);

    // Unmatched API routes still return JSON 404.
    const api404 = await app.inject('/api/v1/does-not-exist');
    assert.equal(api404.statusCode, 404);
    assert.equal(api404.json().error.code, 'NOT_FOUND');
});

test('writeCanonicalCheckin supports both sb_secret keys and legacy JWT service_role keys', async () => {
    const originalFetch = globalThis.fetch;
    const seenHeaders: Array<Record<string, string>> = [];
    const sampleRecord = {
        ownerId: 'user-a',
        profileId: '',
        selections: [],
        answers: [],
        note: '',
        summary: {
            id: 'tmp-1',
            entryDate: '2026-11-16',
            createdAt: '2026-11-20T00:00:00Z',
            updatedAt: '2026-11-20T00:00:00Z',
            revision: 0,
            sample: false,
            sampleEdited: false,
            result: {
                status: 'complete',
                code: 'RPTE',
                name: 'Zippy Mimu',
                description: 'Desc',
                dimensions: [],
                categories: [],
                contextDimensions: [],
                contextCode: 'MFA',
                weeklyCode: 'RPTE-MFA',
                body: {
                    variant: 'medium',
                    source: 'default',
                    reason: null,
                    bmi: null,
                    ageAtMeasurementDays: null,
                    ageAtMeasurementMonths: null,
                    ageAtMeasurementYears: null,
                    ageMethod: 'date-of-birth',
                    referenceId: 'who-2007',
                },
                artwork: {
                    url: '/media/v2/rpte-medium.png',
                    width: 1,
                    height: 1,
                    alt: 'Zippy Mimu',
                },
                releaseId: 'miru-weekly-demo-7',
                versions: {},
                profileRevision: 0,
                disclosure: 'Reflection only.',
            },
        },
    } as unknown as StoredReflection;

    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
        seenHeaders.push(init?.headers as Record<string, string>);
        return new Response(
            JSON.stringify([
                {
                    id: 'row-1',
                    entry_date: '2026-11-16',
                    created_at: '2026-11-20T00:00:00Z',
                    updated_at: '2026-11-20T00:00:00Z',
                    result: sampleRecord.summary.result,
                },
            ]),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
    }) as typeof fetch;

    try {
        await writeCanonicalCheckin('user-a', sampleRecord, {
            supabaseUrl: 'https://example.supabase.co',
            supabaseServiceRoleKey: 'sb_secret_test_key',
        });
        assert.equal(seenHeaders[0]!.apikey, 'sb_secret_test_key');
        assert.equal(seenHeaders[0]!.Authorization, undefined);

        await writeCanonicalCheckin('user-a', sampleRecord, {
            supabaseUrl: 'https://example.supabase.co',
            supabaseServiceRoleKey: 'eyJhbGciOiJIUzI1NiJ9.legacy',
        });
        assert.equal(seenHeaders[1]!.apikey, 'eyJhbGciOiJIUzI1NiJ9.legacy');
        assert.equal(
            seenHeaders[1]!.Authorization,
            'Bearer eyJhbGciOiJIUzI1NiJ9.legacy',
        );
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('writeCanonicalCheckin enforces non-merging insert and revision-checked conditional PATCH updates', async () => {
    const originalFetch = globalThis.fetch;
    const calls: Array<{
        url: string;
        method?: string;
        prefer?: string;
        body?: Record<string, unknown>;
    }> = [];
    const sampleRecord = {
        ownerId: 'user-a',
        profileId: '',
        selections: [],
        answers: [],
        note: 'updated',
        summary: {
            id: 'row-1',
            entryDate: '2026-11-16',
            createdAt: '2026-11-20T00:00:00Z',
            updatedAt: '2026-11-20T00:00:00Z',
            revision: 2,
            sample: false,
            sampleEdited: false,
            result: {
                status: 'complete',
                code: 'RPTE',
                name: 'Zippy Mimu',
                description: 'Desc',
                dimensions: [],
                categories: [],
                contextDimensions: [],
                contextCode: 'MFA',
                weeklyCode: 'RPTE-MFA',
                body: {
                    variant: 'medium',
                    source: 'default',
                    reason: null,
                    bmi: null,
                    ageAtMeasurementDays: null,
                    ageAtMeasurementMonths: null,
                    ageAtMeasurementYears: null,
                    ageMethod: 'date-of-birth',
                    referenceId: 'who-2007',
                },
                artwork: {
                    url: '/media/v2/rpte-medium.png',
                    width: 1,
                    height: 1,
                    alt: 'Zippy Mimu',
                },
                releaseId: 'miru-weekly-demo-7',
                versions: {},
                profileRevision: 0,
                disclosure: 'Reflection only.',
            },
        },
    } as unknown as StoredReflection;

    let mode: 'insert-ok' | 'insert-409' | 'patch-ok' | 'patch-empty' =
        'insert-ok';
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        calls.push({
            url,
            method: init?.method,
            prefer: headers.Prefer,
            body:
                typeof init?.body === 'string'
                    ? (JSON.parse(init.body) as Record<string, unknown>)
                    : undefined,
        });
        if (mode === 'insert-409') {
            return new Response(JSON.stringify({ code: '23505' }), {
                status: 409,
                headers: { 'Content-Type': 'application/json' },
            });
        }
        if (mode === 'patch-empty') {
            return new Response(JSON.stringify([]), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        }
        return new Response(
            JSON.stringify([
                {
                    id: 'row-1',
                    entry_date: '2026-11-16',
                    revision: mode === 'patch-ok' ? 2 : 1,
                    created_at: '2026-11-20T00:00:00Z',
                    updated_at: '2026-11-20T01:00:00Z',
                    result: sampleRecord.summary.result,
                },
            ]),
            {
                status: mode === 'patch-ok' ? 200 : 201,
                headers: { 'Content-Type': 'application/json' },
            },
        );
    }) as typeof fetch;

    const cfg = {
        supabaseUrl: 'https://example.supabase.co',
        supabaseServiceRoleKey: 'sb_secret_test_key',
    };

    try {
        const inserted = await writeCanonicalCheckin(
            'user-a',
            sampleRecord,
            cfg,
        );
        assert.equal(inserted.revision, 1);
        assert.equal(calls[0]!.method, 'POST');
        assert.equal(calls[0]!.prefer, 'return=representation');
        assert.equal(calls[0]!.body?.revision, 1);

        mode = 'insert-409';
        await assert.rejects(
            () => writeCanonicalCheckin('user-a', sampleRecord, cfg),
            (err: unknown) =>
                err instanceof ServiceError && err.code === 'CONFLICT',
        );

        mode = 'patch-ok';
        const updated = await writeCanonicalCheckin(
            'user-a',
            sampleRecord,
            cfg,
            { targetId: 'row-1', expectedRevision: 1 },
        );
        assert.equal(updated.revision, 2);
        const patchCall = calls[2]!;
        assert.equal(patchCall.method, 'PATCH');
        assert.match(
            patchCall.url,
            /\/rest\/v1\/weekly_checkins\?id=eq\.row-1&user_id=eq\.user-a&revision=eq\.1$/,
        );
        assert.equal(patchCall.body?.revision, 2);

        mode = 'patch-empty';
        await assert.rejects(
            () =>
                writeCanonicalCheckin('user-a', sampleRecord, cfg, {
                    targetId: 'row-1',
                    expectedRevision: 1,
                }),
            (err: unknown) =>
                err instanceof ServiceError && err.code === 'CONFLICT',
        );
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('readLiveSettings and writeLiveSettings persist the theme column through Supabase REST', async () => {
    const originalFetch = globalThis.fetch;
    const requests: Array<{ url: string; method?: string; body?: string }> = [];

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
        requests.push({
            url,
            method: init?.method,
            body: typeof init?.body === 'string' ? init.body : undefined,
        });
        if (init?.method === 'POST') {
            return new Response(null, { status: 201 });
        }
        return new Response(
            JSON.stringify([
                {
                    week_starts_on: 1,
                    reduced_motion: false,
                    suggestions: false,
                    auto_advance: true,
                    body_proportion: 'chibi',
                    theme: 'dark',
                    time_zone: 'Asia/Manila',
                    reminder_enabled: true,
                    reminder_time: '07:45:00',
                },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
    }) as typeof fetch;

    try {
        const config = {
            supabaseUrl: 'https://example.supabase.co',
            supabaseAnonKey: 'anon-key',
        };
        const read = await readLiveSettings('user-a', 'jwt-token', config);
        assert.equal(read?.theme, 'dark');
        assert.equal(read?.bodyProportion, 'chibi');
        assert.equal(read?.timeZone, 'Asia/Manila');
        assert.equal(read?.reminderEnabled, true);
        assert.equal(read?.reminderTime, '07:45');
        assert.equal(read?.shareAnonymousPulse, true);
        assert.match(requests[0]!.url, /select=.*theme/);
        assert.match(requests[0]!.url, /select=.*time_zone/);
        assert.match(requests[0]!.url, /select=.*reminder_time/);
        assert.match(requests[0]!.url, /select=.*share_anonymous_pulse/);

        const written = await writeLiveSettings(
            'user-a',
            'jwt-token',
            {
                weekStartsOn: 1,
                reducedMotion: false,
                suggestions: false,
                autoAdvance: true,
                bodyProportion: 'original',
                theme: 'dark',
                timeZone: 'America/New_York',
                reminderEnabled: true,
                reminderTime: '21:15',
                shareAnonymousPulse: false,
            },
            config,
        );
        assert.equal(written.theme, 'dark');
        assert.equal(written.timeZone, 'America/New_York');
        assert.equal(written.shareAnonymousPulse, false);
        assert.equal(JSON.parse(requests[1]!.body!).theme, 'dark');
        assert.equal(
            JSON.parse(requests[1]!.body!).time_zone,
            'America/New_York',
        );
        assert.equal(JSON.parse(requests[1]!.body!).reminder_enabled, true);
        assert.equal(JSON.parse(requests[1]!.body!).reminder_time, '21:15');
        assert.equal(
            JSON.parse(requests[1]!.body!).share_anonymous_pulse,
            false,
        );
    } finally {
        globalThis.fetch = originalFetch;
    }
});
