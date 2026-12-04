import { manualQuestions } from './setup';
import { expect, test } from '@playwright/test';

test('an unavailable proxy recovers into a guest check-in and result without a stale account error', async ({
    page,
}) => {
    await page.route('**/api/v1/**', (route) =>
        route.fulfill({ status: 502, contentType: 'text/plain', body: '' }),
    );
    await page.goto('/checkin?week=2026-10-28');
    await expect(page.getByRole('alert')).toContainText(
        'The demo service is unavailable.',
    );
    await expect(
        page.getByRole('link', { name: 'Back to homepage', exact: true }),
    ).toBeVisible();
    await expect(
        page.getByRole('link', { name: 'Return to demo sign-in', exact: true }),
    ).toHaveCount(0);
    await expect(page.getByLabel('A day in this week')).toHaveCount(0);
    await page.unroute('**/api/v1/**');
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.locator('[data-age-gate]')).toBeVisible();
    await page.getByLabel('How old are you? (in years)').fill('16');
    await page
        .getByRole('button', { name: 'Start check-in', exact: true })
        .click();
    await expect(page.getByRole('radio')).toHaveCount(5);
    const id = new URL(page.url()).searchParams.get('session');
    const session = await (
        await page.request.get(`/api/v1/checkins/${id}`)
    ).json();
    expect(session.weekStart).toBe('2026-10-26');
    const response = await page.request.post(`/api/v1/checkins/${id}/submit`, {
        data: {
            answers: session.questions.map(
                (q: { id: string; choices: { id: string }[] }) => ({
                    questionId: q.id,
                    choiceId: q.choices[2].id,
                }),
            ),
            note: 'Recovery check',
            expectedRevision: session.revision,
            idempotencyKey: 'recovered-service-preview',
        },
    });
    expect(response.ok()).toBe(true);
    const preview = await response.json();
    await page.getByRole('button', { name: 'Exit', exact: false }).click();
    await page
        .getByRole('button', { name: 'Save draft and exit', exact: true })
        .click();
    await expect(
        page.getByRole('heading', {
            name: 'A little space for this week.',
            exact: true,
        }),
    ).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.goto(`/dashboard?session=${id}&preview=${preview.previewId}`);
    await expect(page.locator('[data-stat-row]')).toHaveCount(7);
    await expect(
        page.locator('[data-reflection-date]').filter({ hasText: '(Unsaved)' }),
    ).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('retrying an existing draft keeps its answers and note', async ({
    page,
}) => {
    const started = await page.request.post('/api/v1/checkins', {
        data: { ageYears: 16 },
    });
    const session = await started.json();
    const answer = {
        questionId: session.questions[0].id,
        choiceId: session.questions[0].choices[2].id,
    };
    const saved = await page.request.put(
        `/api/v1/checkins/${session.id}/draft`,
        {
            data: {
                answers: [answer],
                note: 'Keep this weekly note.',
                expectedRevision: session.revision,
            },
        },
    );
    expect(saved.ok()).toBe(true);
    const url = `**/api/v1/checkins/${session.id}`;
    await page.route(url, (route) =>
        route.fulfill({ status: 502, contentType: 'text/plain', body: '' }),
    );
    await page.goto(`/checkin?session=${session.id}`);
    await expect(page.getByRole('alert')).toContainText(
        'demo service is unavailable',
    );
    await page.unroute(url);
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Previous', exact: true }).click();
    await expect(page.getByRole('radio').nth(2)).toBeChecked();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    const restored = await (
        await page.request.get(`/api/v1/checkins/${session.id}`)
    ).json();
    expect(restored.note).toBe('Keep this weekly note.');
    expect(restored.answers).toEqual([answer]);
});

test.beforeEach(async ({ page }) => {
    await manualQuestions(page);
});
