import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';

test('Account settings downloads a full JSON copy of the account', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await previewLogin(page, 'returning');
    await page.goto('/account-settings');

    const button = page.locator('[data-export-account]');
    await expect(button).toBeVisible();
    await expect(button).toBeEnabled();

    const downloadPromise = page.waitForEvent('download');
    await button.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(
        /^miru-account-export-\d{4}-\d{2}-\d{2}\.json$/,
    );

    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const parsed = JSON.parse(await readFile(filePath!, 'utf8'));
    expect(parsed).toMatchObject({
        profile: expect.any(Object),
        preferences: expect.any(Object),
        reflections: expect.any(Array),
        dew: {
            balance: expect.any(Number),
            ledger: expect.any(Array),
        },
        wardrobe: {
            owned: expect.any(Array),
        },
        badges: expect.any(Array),
    });
    expect(parsed.reflections.length).toBeGreaterThan(0);
});
