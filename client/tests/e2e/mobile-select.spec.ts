import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';
test.use({ viewport: { width: 390, height: 844 } });
test('mobile dropdown cancels highlight, dismisses on blur, and preserves native dates', async ({
    page,
}) => {
    await previewLogin(page);
    await page.goto('/account-settings');
    await page.getByRole('button', { name: 'Edit height' }).click();
    const select = page.getByLabel('Height units');
    await select.click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('End');
    await page.keyboard.press('Escape');
    await expect(select).toContainText('Centimetres');
    await select.click();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await select.click();
    await page.getByRole('option', { name: 'Feet and inches' }).click();
    await expect(page.getByLabel('Feet', { exact: true })).toBeVisible();
    await select.click();
    await page.getByRole('heading', { name: 'Edit height' }).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Edit date of birth' }).click();
    await expect(
        page.getByLabel('Date of birth', { exact: true }),
    ).toHaveAttribute('type', 'date');
});
