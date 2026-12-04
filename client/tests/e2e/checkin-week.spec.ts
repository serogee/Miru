import { expect, test } from '@playwright/test';
import { createPreview, manualQuestions, previewLogin } from './setup';

test('an occupied day opens a dialog to update today with fresh answers and locks past retakes', async ({
    page,
}) => {
    await previewLogin(page);
    await manualQuestions(page);
    const { session, preview } = await createPreview(page);
    const saved = await page.request.post(
        `/api/v1/checkins/${session.id}/save`,
        {
            data: {
                previewId: preview.previewId,
                idempotencyKey: 'save-current-day',
            },
        },
    );
    expect(saved.ok()).toBe(true);
    const entry = await saved.json();

    await page.goto('/checkin');
    const duplicate = page.getByRole('dialog', {
        name: 'Today already has an entry',
    });
    await expect(duplicate).toBeVisible();
    await expect(page).toHaveURL(/\/checkin$/);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(
        duplicate.getByRole('link', { name: 'View on dashboard' }),
    ).toBeVisible();

    await duplicate
        .getByRole('button', { name: "Update today's entry" })
        .click();
    await expect(
        page.getByText('Question 1 of 28', { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: 'Not sure', exact: true }),
    ).toHaveCount(0);
    const updateId = new URL(page.url()).searchParams.get('session');
    const draft = await (
        await page.request.get(`/api/v1/checkins/${updateId}`)
    ).json();
    expect(draft).toMatchObject({
        retakeId: entry.id,
        entryDate: entry.entryDate,
        answers: [],
    });

    // Direct navigation to retake a past sample entry shows a clear locked notice.
    const history = (
        await (await page.request.get('/api/v1/reflections?limit=50')).json()
    ).items;
    const pastSample = history.find((item: { sample: boolean }) => item.sample);
    expect(pastSample).toBeTruthy();
    await page.goto(`/checkin?retake=${encodeURIComponent(pastSample.id)}`);
    await expect(page.getByRole('alert')).toContainText(/locked/i);
    await expect(
        page.getByRole('link', { name: 'Back to dashboard' }),
    ).toBeVisible();
});
