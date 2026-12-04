import { expect, test } from '@playwright/test';
import { previewLogin, selectOption } from './setup';

for (const viewport of [
    { width: 320, height: 568 },
    { width: 844, height: 390 },
    { width: 1440, height: 900 },
]) {
    test.describe(`trends ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport });
        test('starts with Rest and keeps graph, readout and table selections together', async ({
            page,
        }, testInfo) => {
            const errors: string[] = [];
            page.on('pageerror', (error) => errors.push(error.message));
            await previewLogin(page);
            await page.goto('/dashboard');
            if (viewport.width < 768)
                await page
                    .getByRole('button', {
                        name: 'Expand result panel',
                        exact: true,
                    })
                    .click();
            const openTrends = page.getByRole('button', {
                name: 'Trends',
                exact: true,
            });
            await openTrends.click();
            const dialog = page.getByRole('dialog');
            const categories = dialog.getByRole('group', {
                name: 'Trend categories',
            });
            const rest = categories.getByRole('button', {
                name: 'Rest',
                exact: true,
            });
            const pressure = categories.getByRole('button', {
                name: 'Pressure',
                exact: true,
            });
            const series = dialog.locator('[data-trend-series]');
            const readout = dialog.getByRole('region', {
                name: 'Selected entry values',
            });
            await expect(categories.getByRole('button')).toHaveCount(4);
            await expect(
                categories.locator('[aria-pressed="true"]'),
            ).toHaveCount(1);
            await expect(rest).toHaveAttribute('aria-pressed', 'true');
            await expect(series).toHaveCount(1);
            await expect(series).toHaveAttribute('data-trend-series', 'rest');
            await expect(
                dialog.locator(
                    '[data-trend-series="rest"] path[data-trend-segment="gap"]',
                ),
            ).toHaveCount(1);
            await expect(dialog.getByRole('img')).toHaveAccessibleName(
                /^Rest by date\./,
            );
            await expect(readout.locator('dt')).toHaveText(['Rest']);
            await dialog.getByText('View data table', { exact: true }).click();
            await expect(dialog.locator('thead th')).toHaveText([
                'Date',
                'Rest',
            ]);
            await expect(dialog.locator('tbody tr')).toHaveCount(12);
            const bounds = await dialog.evaluate((element) => {
                const graph = element
                    .querySelector('svg[role="img"]')!
                    .getBoundingClientRect();
                const panel = element.getBoundingClientRect();
                const table = element.querySelector('table')!;
                return {
                    graphLeft: graph.left,
                    graphRight: graph.right,
                    panelLeft: panel.left,
                    panelRight: panel.right,
                    tableWidth: table.getBoundingClientRect().width,
                    containerWidth: table.parentElement!.clientWidth,
                    pageWidth: document.documentElement.scrollWidth,
                    width: innerWidth,
                };
            });
            expect(bounds.graphLeft).toBeGreaterThanOrEqual(bounds.panelLeft);
            expect(bounds.graphRight).toBeLessThanOrEqual(bounds.panelRight);
            expect(bounds.tableWidth).toBeLessThanOrEqual(
                bounds.containerWidth + 1,
            );
            expect(bounds.pageWidth).toBe(bounds.width);
            await dialog.getByText('View data table', { exact: true }).click();
            await dialog.evaluate((element) => (element.scrollTop = 0));
            await page.screenshot({
                path: testInfo.outputPath('rest-default-trends.png'),
            });
            await pressure.focus();
            await page.keyboard.press('Space');
            await expect(series).toHaveCount(2);
            const entryDate = dialog.getByRole('combobox', {
                name: 'Date',
                exact: true,
            });
            await selectOption(page, entryDate, { index: 5 });
            await entryDate.focus();
            await expect(entryDate).toBeFocused();
            await expect(pressure).toHaveAttribute('aria-pressed', 'true');
            await expect(readout.locator('dt')).toHaveText([
                'Rest',
                'Pressure',
            ]);
            await dialog.getByText('View data table', { exact: true }).click();
            await expect(dialog.locator('thead th')).toHaveText([
                'Date',
                'Rest',
                'Pressure',
            ]);
            await pressure.click();
            await rest.click();
            await expect(series).toHaveCount(0);
            await expect(
                dialog.getByText('Choose a category above to show its line.'),
            ).toBeVisible();
            await expect(dialog.getByRole('img')).toHaveAccessibleName(
                /^No categories selected\./,
            );
            await expect(readout.locator('dt')).toHaveCount(0);
            await expect(dialog.locator('thead th')).toHaveText(['Date']);
            await pressure.click();
            await expect(series).toHaveCount(1);
            await expect(series).toHaveAttribute(
                'data-trend-series',
                'pressure',
            );
            await page.keyboard.press('Escape');
            await openTrends.click();
            await expect(rest).toHaveAttribute('aria-pressed', 'true');
            await expect(pressure).toHaveAttribute('aria-pressed', 'false');
            await expect(series).toHaveCount(1);
            expect(errors).toEqual([]);
            expect(
                await page.evaluate(() => document.documentElement.scrollWidth),
            ).toBe(viewport.width);
        });
    });
}
