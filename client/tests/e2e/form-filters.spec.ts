import { expect, test, type Locator } from '@playwright/test';

async function contrast(button: Locator) {
    return button.evaluate((element) => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const context = canvas.getContext('2d')!;
        context.fillStyle = '#fff';
        context.fillRect(0, 0, 1, 1);
        const ancestors: Element[] = [];
        for (
            let node: Element | null = element;
            node;
            node = node.parentElement
        )
            ancestors.unshift(node);
        for (const node of ancestors) {
            context.fillStyle = getComputedStyle(node).backgroundColor;
            context.fillRect(0, 0, 1, 1);
        }
        const background = context.getImageData(0, 0, 1, 1).data;
        context.fillStyle = getComputedStyle(element).color;
        context.fillRect(0, 0, 1, 1);
        const foreground = context.getImageData(0, 0, 1, 1).data;
        const luminance = (rgb: Uint8ClampedArray) => {
            const linear = [...rgb].slice(0, 3).map((value) => {
                const channel = value / 255;
                return channel <= 0.04045
                    ? channel / 12.92
                    : ((channel + 0.055) / 1.055) ** 2.4;
            });
            return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
        };
        const a = luminance(background),
            b = luminance(foreground);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
}

for (const viewport of [
    { width: 320, height: 568 },
    { width: 844, height: 390 },
    { width: 1440, height: 900 },
]) {
    test.describe(`form filters ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: viewport.width === 320 });
        test('remain visible and readable through selection, hover, keyboard and touch', async ({
            page,
        }, testInfo) => {
            const errors: string[] = [];
            page.on('pageerror', (error) => errors.push(error.message));
            await page.goto('/mimu-forms');
            const filters = page.getByRole('group', {
                name: 'Filter Mimu forms',
            });
            const labels = [
                'All forms',
                'Rested',
                'Sleepy',
                'Taking it slow',
                'Still taking shape',
            ];
            const cards = page.locator('#all-forms li');
            await expect(cards).toHaveCount(16);
            const sizes = await filters
                .getByRole('button')
                .evaluateAll((buttons) =>
                    buttons.map((button) => {
                        const box = button.getBoundingClientRect();
                        return { width: box.width, height: box.height };
                    }),
                );
            expect(
                sizes.every((size) => size.width >= 44 && size.height >= 44),
            ).toBe(true);
            for (const label of labels) {
                const button = filters.getByRole('button', {
                    name: label,
                    exact: true,
                });
                if (viewport.width === 320) await button.tap();
                else await button.click();
                await expect(button).toHaveAttribute('aria-pressed', 'true');
                await expect(cards).toHaveCount(
                    label === 'All forms'
                        ? 16
                        : label === 'Still taking shape'
                          ? 4
                          : 8,
                );
                await button.hover();
                expect(
                    await contrast(button),
                    `${label} selected hover contrast`,
                ).toBeGreaterThanOrEqual(4.5);
                await page.mouse.move(0, 0);
                await button.focus();
                await expect(button).toBeFocused();
                expect(
                    await contrast(button),
                    `${label} selected focus contrast`,
                ).toBeGreaterThanOrEqual(4.5);
                await page.keyboard.press('Space');
                await expect(button).toHaveAttribute('aria-pressed', 'true');
                await expect(filters.getByRole('button')).toHaveText(labels);
                for (const other of await filters.getByRole('button').all()) {
                    await expect(other).toBeVisible();
                    await other.hover();
                    expect(await contrast(other)).toBeGreaterThanOrEqual(4.5);
                }
                const currentSizes = await filters
                    .getByRole('button')
                    .evaluateAll((buttons) =>
                        buttons.map((button) => {
                            const box = button.getBoundingClientRect();
                            return { width: box.width, height: box.height };
                        }),
                    );
                expect(currentSizes).toEqual(sizes);
            }
            await filters
                .getByRole('button', { name: 'Rested', exact: true })
                .click();
            await page.screenshot({
                path: testInfo.outputPath('rested-filter.png'),
            });
            await filters
                .getByRole('button', { name: 'All forms', exact: true })
                .click();
            await expect(cards).toHaveCount(16);
            const width = await page.evaluate(() => ({
                scroll: document.documentElement.scrollWidth,
                available: document.documentElement.clientWidth,
                viewport: innerWidth,
            }));
            expect(width.scroll).toBeLessThanOrEqual(width.available);
            expect(width.viewport).toBe(viewport.width);
            expect(errors).toEqual([]);
        });
    });
}
