import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';
test.use({
    viewport: { width: 390, height: 844 },
    // Headless Chromium hides scroll bars by default. Show them so the
    // scroll bar drag test can press on a real scroll bar.
    launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] },
});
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
test('time zone dropdown stays open while its scroll bar is dragged', async ({
    page,
    browserName,
}) => {
    test.skip(
        browserName !== 'chromium',
        'Scroll bar geometry is checked in Chromium only',
    );
    await previewLogin(page);
    await page.goto('/settings');
    await page.getByLabel('Time zone').click();
    const list = page.getByRole('listbox');
    await expect(list).toBeVisible();
    const metrics = await list.evaluate((element) => {
        element.scrollTop = 0;
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
            right: box.right - parseFloat(style.borderRightWidth),
            top: box.top + parseFloat(style.borderTopWidth),
            scrollBar:
                element.offsetWidth -
                element.clientWidth -
                parseFloat(style.borderLeftWidth) -
                parseFloat(style.borderRightWidth),
        };
    });
    expect(metrics.scrollBar).toBeGreaterThan(0);
    const x = metrics.right - metrics.scrollBar / 2;
    await page.mouse.move(x, metrics.top + 6);
    await page.mouse.down();
    await page.mouse.move(x, metrics.top + 120, { steps: 8 });
    await page.mouse.up();
    await expect(list).toBeVisible();
    expect(await list.evaluate((element) => element.scrollTop)).toBeGreaterThan(
        0,
    );
});
test('time zone dropdown filters options as the user types', async ({
    page,
}) => {
    await previewLogin(page);
    await page.goto('/settings');
    const select = page.getByLabel('Time zone');
    await select.click();
    const filter = page.getByRole('combobox', { name: 'Filter options' });
    await expect(filter).toBeFocused();
    await filter.fill('tokyo');
    await expect(page.getByRole('option')).toHaveText(['Asia/Tokyo']);
    await filter.press('Enter');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(select).toHaveAttribute('data-value', 'Asia/Tokyo');
    await expect(select).toBeFocused();
});
