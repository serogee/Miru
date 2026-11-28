import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';

test('a chosen Mimu body shape is saved and redraws every Mimu', async ({
    page,
}) => {
    await previewLogin(page);
    const mimu = page.getByRole('img', { name: /^Sleepy Mimu/ }).first();
    await page.goto('/mimu-forms/spcd');
    await expect(mimu).toBeVisible();
    const original = await mimu.getAttribute('src');
    expect(original).toMatch(/^data:image\/png/);

    await page.goto('/settings');
    const choice = page.getByRole('radio', { name: 'Chibi', exact: true });
    await expect(
        page.getByRole('radio', { name: 'Original', exact: true }),
    ).toBeChecked();
    await page.getByText('Chibi', { exact: true }).click();
    await expect(choice).toBeChecked();
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByRole('status')).toContainText('Preferences saved');
    await page.reload();
    await expect(choice).toBeChecked();
    expect(
        (await (await page.request.get('/api/v1/account')).json()).preferences
            .bodyProportion,
    ).toBe('chibi');

    await page.goto('/mimu-forms/spcd');
    await expect(mimu).toBeVisible();
    const chibi = await mimu.getAttribute('src');
    expect(chibi).toMatch(/^data:image\/png/);
    expect(chibi).not.toBe(original);
});
