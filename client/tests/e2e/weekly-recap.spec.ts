import { expect, test } from '@playwright/test';
import { createPreview, previewLogin } from './setup';

function addDays(day: string, days: number) {
    const date = new Date(`${day}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

test('last week comes back as one recap notice that opens the week in review', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await previewLogin(page);
    const { url } = await createPreview(page);
    await page.goto(url);
    await page
        .getByRole('button', { name: 'Save this check-in', exact: true })
        .click();
    await expect(page.locator('[data-reward-notice]')).toBeVisible();
    const items = (
        await (await page.request.get('/api/v1/reflections?limit=50')).json()
    ).items as { entryDate: string; sample: boolean }[];
    const saved = items.find((item) => !item.sample)!;

    // A week later in the browser, the saved check-in sits in last week.
    // The server still lives in this week, so the open call answers with
    // the wallet as it would once the week has ended.
    await page.clock.install({
        time: new Date(`${addDays(saved.entryDate, 7)}T12:00:00`),
    });
    let expectedAfterRecap = 0;
    await page.route('**/api/v1/recaps/*/open', async (route) => {
        const wallet = await (await page.request.get('/api/v1/wallet')).json();
        expectedAfterRecap = wallet.balance + 25;
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                wallet: { ...wallet, balance: expectedAfterRecap },
                awarded: true,
            }),
        });
    });
    await page.goto('/dashboard');

    const notice = page.locator('[data-recap-notice]');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('Last week is ready to look back on.');
    await notice.getByRole('button', { name: 'Open recap' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('[data-recap-dialog]')).toBeVisible();
    await expect(dialog.locator('ol > li')).toHaveCount(1);
    await expect(dialog).toContainText('Nothing moved more than the usual');
    await expect(dialog.locator('[data-recap-dew]')).toContainText('+25 Dew');
    await expect(page.locator('[data-dew-pill]')).toHaveText(
        `${expectedAfterRecap} Dew`,
    );
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(notice).toHaveCount(0);

    await page.reload();
    await expect(page.locator('[data-dew-pill]')).toBeVisible();
    await expect(page.locator('[data-recap-notice]')).toHaveCount(0);
});
