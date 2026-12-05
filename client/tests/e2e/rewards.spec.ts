import { expect, test } from '@playwright/test';
import { createPreview, previewLogin } from './setup';

test('saving a check-in shows the Dew and badges it earned, then the shelf keeps them', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await previewLogin(page);
    const { url } = await createPreview(page);
    await page.goto(url);
    await page
        .getByRole('button', { name: 'Save this check-in', exact: true })
        .click();

    const notice = page.locator('[data-reward-notice]');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('+15 Dew for checking in');
    await expect(notice).toContainText('New badge: First check-in');
    await expect(notice).toContainText('New badge: First note');
    await expect(notice).not.toContainText('starter gift');
    await expect(page.locator('[data-dew-pill]')).toHaveText('65 Dew');
    await notice.getByRole('button', { name: 'Dismiss', exact: true }).click();
    await expect(notice).toHaveCount(0);

    await page.goto('/account-settings');
    const shelf = page.locator('[data-badge-shelf]');
    await expect(shelf).toBeVisible();
    await expect(
        shelf.locator('[data-badge="first-checkin"][data-earned="true"]'),
    ).toBeVisible();
    await expect(
        shelf.locator('[data-badge="checkins-3"][data-earned="false"]'),
    ).toContainText('Check in on 3 days');
});
