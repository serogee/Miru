import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';

test('the Camp Pack tries items on for free, unlocks with Dew and sets the daily outfit', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await previewLogin(page);
    await page.goto('/dashboard');
    await page.locator('[data-dew-pill]').click();
    await expect(page).toHaveURL(/\/camp-pack$/);
    const balance = page.locator('[data-camp-balance]');
    await expect(balance).toHaveText('50 Dew');

    await page.getByRole('tab', { name: 'Pond Finds' }).click();
    const sprout = page.locator('[data-item="clover-sprout"]');
    await sprout.getByRole('button', { name: /Clover Sprout/ }).click();
    await expect(
        sprout.getByRole('button', { name: /Clover Sprout/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(balance).toHaveText('50 Dew');
    const wear = page.getByRole('button', { name: 'Wear on each new day' });
    await expect(wear).toBeDisabled();

    await sprout.getByRole('button', { name: 'Unlock for 25 Dew' }).click();
    await expect(balance).toHaveText('25 Dew');
    await expect(page.locator('[data-dew-pill]')).toHaveText('25 Dew');
    await expect(
        page.getByText(/25 Dew when you open last week's recap/i),
    ).toBeVisible();
    await expect(
        page.locator('[data-item="leaf-hood"]').getByRole('button', {
            name: 'Unlock for 40 Dew',
        }),
    ).toBeDisabled();

    await wear.click();
    await expect(
        page.getByRole('status').filter({ hasText: 'each new day' }),
    ).toBeVisible();
    const wallet = await (await page.request.get('/api/v1/wallet')).json();
    expect(wallet.defaultOutfit).toEqual({ head: 'clover-sprout' });
    expect(wallet.owned).toContain('clover-sprout');

    await page.getByRole('tab', { name: 'Your Camp Pack' }).click();
    await expect(page.locator('[data-item="clover-sprout"]')).toBeVisible();
    await page.getByRole('button', { name: 'Classic Mimu' }).click();
    await wear.click();
    await expect
        .poll(
            async () =>
                (await (await page.request.get('/api/v1/wallet')).json())
                    .defaultOutfit,
        )
        .toBe(null);

    await page.goto('/');
    await expect(page.locator('[data-dew-pill]')).toHaveText('25 Dew');
});
