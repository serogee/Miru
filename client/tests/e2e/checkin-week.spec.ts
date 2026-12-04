import { expect, test } from '@playwright/test';
import { createPreview, manualQuestions, previewLogin } from './setup';

test('an occupied week opens a dialog and updates its entry with fresh answers', async ({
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
                idempotencyKey: 'save-current-week',
            },
        },
    );
    expect(saved.ok()).toBe(true);
    const entry = await saved.json();

    await page.goto('/checkin');
    const duplicate = page.getByRole('dialog', {
        name: 'This week already has an entry',
    });
    await expect(duplicate).toBeVisible();
    await expect(page).toHaveURL(/\/checkin$/);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await duplicate
        .getByRole('button', { name: 'Choose another week' })
        .click();
    const chooser = page.getByRole('dialog', {
        name: 'Choose a check-in week',
    });
    await chooser.getByLabel('A day in this week').fill('2020-03-02');
    await chooser.getByRole('button', { name: 'Open this week' }).click();
    await expect(page.locator('[data-age-gate]')).toBeVisible();
    await page.getByLabel('How old are you? (in years)').fill('16');
    await page
        .getByRole('button', { name: 'Start check-in', exact: true })
        .click();

    const week = page.getByRole('button', { name: /^Change check-in week/ });
    await expect(week).toBeEnabled();
    const otherDraftUrl = page.url();
    await page.getByRole('radio', { name: 'Sometimes', exact: true }).check();
    await week.click();
    await chooser.getByLabel('A day in this week').fill(entry.weekStart);
    await chooser.getByRole('button', { name: 'Open this week' }).click();
    await expect(duplicate).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(otherDraftUrl);
    await expect(
        page.getByRole('radio', { name: 'Sometimes', exact: true }),
    ).toBeChecked();

    await week.click();
    await chooser.getByLabel('A day in this week').fill(entry.weekStart);
    await chooser.getByRole('button', { name: 'Open this week' }).click();
    await duplicate.getByRole('button', { name: 'Update this entry' }).click();
    await expect(week).toBeDisabled();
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
        weekStart: entry.weekStart,
        weekEnd: entry.weekEnd,
        answers: [],
    });
});
