import { expect, test } from '@playwright/test';
import { previewLogin, selectOption } from './setup';

test.use({ viewport: { width: 320, height: 568 } });
test('weekly trends fit a phone and provide a keyboard-readable week selector', async ({
    page,
}, testInfo) => {
    await previewLogin(page);
    await page.goto('/dashboard');
    await page
        .getByRole('button', { name: 'Expand result panel', exact: true })
        .click();
    await page.getByRole('button', { name: 'Trends', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('[data-trend-series]')).toHaveCount(7);
    const bounds = await dialog.evaluate((element) => {
        const graph = element
            .querySelector('svg[role="img"]')!
            .getBoundingClientRect();
        const panel = element.getBoundingClientRect();
        return {
            graphLeft: graph.left,
            graphRight: graph.right,
            panelLeft: panel.left,
            panelRight: panel.right,
            pageWidth: document.documentElement.scrollWidth,
            width: innerWidth,
        };
    });
    expect(bounds.graphLeft).toBeGreaterThanOrEqual(bounds.panelLeft);
    expect(bounds.graphRight).toBeLessThanOrEqual(bounds.panelRight);
    expect(bounds.pageWidth).toBe(bounds.width);
    const week = dialog.getByRole('combobox', { name: 'Week', exact: true });
    await selectOption(page, week, { index: 5 });
    await week.focus();
    await expect(week).toBeFocused();
    await expect(
        dialog
            .getByRole('region', { name: 'Selected week values' })
            .locator('dt'),
    ).toHaveCount(7);
    await page.screenshot({
        path: testInfo.outputPath('phone-trends-readout.png'),
    });
    await dialog.getByText('View data table', { exact: true }).click();
    await expect(dialog.locator('tbody tr')).toHaveCount(12);
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
});
