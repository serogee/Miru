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
        page.getByRole('button', { name: 'Load earlier weeks', exact: true }),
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
        .getByRole('button', { name: 'Load earlier weeks', exact: true })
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
    const { session, preview, url } = await createPreview(page, '2026-10-28');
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
    expect(updated.weekStart).toBe(session.weekStart);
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
            (record: { sample: boolean; weekStart: string }) =>
                record.sample && record.weekStart !== session.weekStart,
        ),
    ).toBe(true);
    await expect(
        page.getByRole('button', { name: 'Save this check-in', exact: true }),
    ).toBeVisible();
});

test('a replacement failure stays in its confirmation dialog and can be retried', async ({
    page,
}) => {
    await previewLogin(page);
    const sample = (
        await (await page.request.get('/api/v1/reflections?limit=50')).json()
    ).items[0];
    await page.request.post('/api/v1/auth/signout');
    const { url } = await createPreview(page, sample.weekStart);
    await previewLogin(page, 'returning');
    await page.goto(url);
    await page
        .getByRole('button', { name: 'Save this check-in', exact: true })
        .click();
    await expect(
        page.getByRole('heading', {
            name: 'Replace this sample week?',
            exact: true,
        }),
    ).toBeVisible();
    await page.route('**/api/v1/checkins/*/save', (route) =>
        route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({
                error: {
                    code: 'UNAVAILABLE',
                    message:
                        'The demo could not save this replacement. Try again.',
                    retryable: true,
                },
            }),
        }),
    );
    await page
        .getByRole('button', { name: 'Replace sample with my check-in' })
        .click();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
        'could not save this replacement',
    );
    expect(
        (
            await (
                await page.request.get(`/api/v1/reflections/${sample.id}`)
            ).json()
        ).sample,
    ).toBe(true);
    await page.unroute('**/api/v1/checkins/*/save');
    await page
        .getByRole('button', { name: 'Replace sample with my check-in' })
        .click();
    await expect(page).toHaveURL(new RegExp(`/dashboard\\?id=${sample.id}$`));
    await expect(
        page.locator('[data-reflection-date]').filter({ hasText: '(Saved)' }),
    ).toBeVisible();
    expect(
        (
            await (
                await page.request.get(`/api/v1/reflections/${sample.id}`)
            ).json()
        ).revision,
    ).toBe(2);
});
