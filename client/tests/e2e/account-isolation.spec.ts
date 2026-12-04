import { expect, test } from '@playwright/test';
import { createPreview, previewLogin } from './setup';

test('a late history response does not reopen a dialog after logout', async ({
    page,
}) => {
    await previewLogin(page);
    const { session, preview } = await createPreview(page);
    const saved = await page.request.post(
        `/api/v1/checkins/${session.id}/save`,
        {
            data: {
                previewId: preview.previewId,
                idempotencyKey: 'late-history-save',
            },
        },
    );
    expect(saved.ok()).toBe(true);
    await page.goto('/dashboard');
    await expect(
        page.getByRole('button', {
            name: 'Load earlier entries',
            exact: true,
        }),
    ).toBeVisible();
    let release!: () => void;
    let requested!: () => void;
    const held = new Promise<void>((resolve) => {
        release = resolve;
    });
    const started = new Promise<void>((resolve) => {
        requested = resolve;
    });
    await page.route('**/api/v1/reflections?*', async (route) => {
        if (!new URL(route.request().url()).searchParams.has('cursor'))
            return route.continue();
        requested();
        await held;
        await route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({
                error: {
                    code: 'UNAVAILABLE',
                    message: 'The older weeks could not load.',
                    retryable: true,
                },
            }),
        });
    });
    await page
        .getByRole('button', { name: 'Load earlier entries', exact: true })
        .click();
    await started;
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('button', { name: 'Sign out of demo' }).click();
    await expect(
        page.getByRole('link', {
            name: 'Log in to a test account',
            exact: true,
        }),
    ).toBeVisible();
    const delivered = page.waitForResponse((response) =>
        new URL(response.url()).searchParams.has('cursor'),
    );
    release();
    await (await delivered).finished();
    await page.evaluate(
        () =>
            new Promise<void>((resolve) =>
                requestAnimationFrame(() =>
                    requestAnimationFrame(() => resolve()),
                ),
            ),
    );
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('aside li')).toHaveCount(0);
    await expect(
        page.getByRole('link', {
            name: 'Log in to a test account',
            exact: true,
        }),
    ).toBeVisible();
});

test('first-login measurements update the unsaved build while preserving the guest week and answers', async ({
    page,
}) => {
    const { session, preview, url } = await createPreview(page);
    await page.goto(url);
    await page.getByRole('button', { name: 'Log in to save' }).click();
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await page.getByRole('button', { name: 'Preview first visit' }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel('Date of birth', { exact: true }).fill('2010-01-01');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page
        .getByRole('radio', { name: 'Female reference', exact: true })
        .click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel('Height in centimetres').fill('165');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel('Weight in kilograms').fill('84');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel('Measurement date').fill('2026-11-01');
    await page
        .getByRole('button', { name: 'Save profile and continue' })
        .click();
    await expect(page).toHaveURL(
        /\/dashboard\?session=.*preview=.*buildChanged=1/,
    );
    await expect(page.locator('[data-reflection-date]')).toContainText(
        'Build updated',
    );
    const params = new URL(page.url()).searchParams;
    const path = `/api/v1/checkins/${params.get('session')}/previews/${params.get('preview')}`;
    const updated = (await (await page.request.get(path)).json()).reflection;
    expect(updated.entryDate).toBe(session.entryDate);
    expect(updated.result.releaseId).toBe(preview.reflection.result.releaseId);
    expect(updated.result.weeklyCode).toBe(
        preview.reflection.result.weeklyCode,
    );
    expect(updated.result.body.variant).toBe('fuller');
    const answers = await (await page.request.get(path + '/answers')).json();
    expect(answers.note).toBe('A quiet week.');
    expect(
        answers.answers.map((a: { choiceId: string }) => a.choiceId),
    ).toEqual(
        session.questions.map(
            (q: { choices: { id: string }[] }) => q.choices[2].id,
        ),
    );
    const history = (
        await (await page.request.get('/api/v1/reflections?limit=50')).json()
    ).items;
    expect(history).toHaveLength(12);
    expect(
        history.every(
            (record: { sample: boolean; entryDate: string }) =>
                record.sample && record.entryDate !== session.entryDate,
        ),
    ).toBe(true);
    await expect(
        page.getByRole('button', { name: 'Save this check-in', exact: true }),
    ).toBeVisible();
});

test('a guest preview colliding with today opens the collision dialog without silently overwriting', async ({
    page,
}) => {
    await previewLogin(page);
    const first = await createPreview(page);
    const savedToday = await (
        await page.request.post(`/api/v1/checkins/${first.session.id}/save`, {
            data: {
                previewId: first.preview.previewId,
                idempotencyKey: 'collision-today-initial',
            },
        })
    ).json();
    await page.request.post('/api/v1/auth/signout');
    const { url } = await createPreview(page);
    await previewLogin(page, 'returning');
    await page.goto(url);
    await page
        .getByRole('button', { name: 'Save this check-in', exact: true })
        .click();
    await expect(
        page.getByRole('dialog').getByRole('heading', {
            name: 'Today already has an entry',
            exact: true,
        }),
    ).toBeVisible();
    await expect(
        page.getByRole('link', {
            name: /Update today's entry/i,
        }),
    ).toBeVisible();
    const after = await (
        await page.request.get(`/api/v1/reflections/${savedToday.id}`)
    ).json();
    expect(after.revision).toBe(1);
});
