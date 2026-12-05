import { expect, test } from '@playwright/test';
import {
    createPreview,
    manualQuestions,
    previewLogin,
    selectOption,
} from './setup';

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

test('settings time zone and week start regroup history headers and welcome-back appears after >7 day gap', async ({
    page,
}) => {
    await previewLogin(page);
    await page.goto('/dashboard');
    const desktopHeaderLocator = page.locator('aside [data-week-group-header]');
    await expect(desktopHeaderLocator.first()).toBeVisible();
    const desktopHeadersBefore = await desktopHeaderLocator.allTextContents();
    expect(desktopHeadersBefore.length).toBeGreaterThan(0);

    // Update Time zone and Start my week on in Settings.
    await page.goto('/settings');
    await expect(page.getByLabel('Time zone')).toBeVisible();
    await selectOption(page, page.getByLabel('Time zone'), {
        label: 'Asia/Tokyo',
    });
    await selectOption(page, page.getByLabel('Start my week on'), {
        label: 'Sunday',
    });
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByRole('status')).toContainText('Preferences saved');

    await page.goto('/dashboard');
    await expect(desktopHeaderLocator.first()).toBeVisible();
    const desktopHeadersAfter = await desktopHeaderLocator.allTextContents();
    expect(desktopHeadersAfter.length).toBeGreaterThan(0);
    expect(desktopHeadersAfter).not.toEqual(desktopHeadersBefore);

    // Verify mobile history drawer also renders week group headers.
    await page.setViewportSize({ width: 390, height: 844 });
    await page
        .getByRole('button', { name: 'Saved check-ins', exact: true })
        .click();
    const drawerHeaders = page
        .getByRole('dialog')
        .locator('[data-week-group-header]');
    expect(await drawerHeaders.count()).toBeGreaterThan(0);
    await page.keyboard.press('Escape');

    // Verify gentle welcome-back banner when latest entry is > 7 days old and can be dismissed.
    await page.setViewportSize({ width: 1280, height: 800 });
    const history = (
        await (await page.request.get('/api/v1/reflections?limit=50')).json()
    ).items;
    const olderOnly = history.slice(4); // daysAgo starts at 8+ days ago
    await page.route('**/api/v1/reflections?*', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ items: olderOnly, nextCursor: null }),
        });
    });
    await page.goto('/dashboard');
    const welcome = page.locator('[data-welcome-back]');
    await expect(welcome).toBeVisible();
    await expect(welcome).toContainText(/Welcome back/i);
    await expect(welcome).toContainText('20 Dew welcome gift');
    // Sample entries earn nothing, so the header shows the starter gift.
    await expect(page.locator('[data-dew-pill]')).toHaveText('50 Dew');
    await welcome.getByRole('button', { name: 'Dismiss', exact: true }).click();
    await expect(welcome).toHaveCount(0);
});
