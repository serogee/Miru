import { expect, test, type Page } from '@playwright/test';

async function ready(page: Page) {
    await expect(page.locator('.hero')).not.toHaveClass(/scene-initializing/);
    await page.evaluate(async () => {
        await document.fonts.ready;
        document.documentElement.style.scrollBehavior = 'auto';
        await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
    });
}

async function foreground(page: Page) {
    return page.locator('.hero').evaluate((hero) => {
        const bounds = hero.getBoundingClientRect();
        const image = hero
            .querySelector('.grass-band-6')!
            .getBoundingClientRect();
        const layer = hero.querySelector('.grass-motion-6')!;
        const fade = getComputedStyle(layer, '::after');
        return {
            height: bounds.height,
            bottom: bounds.bottom,
            imageBottom: image.bottom,
            blendBottom:
                layer.getBoundingClientRect().top +
                parseFloat(fade.top) +
                parseFloat(fade.height),
        };
    });
}

for (const [width, height] of [
    [1440, 900],
    [1920, 933],
    [1920, 1080],
    [2560, 1080],
    [3440, 1440],
    [768, 1024],
    [390, 844],
]) {
    test.describe(`foreground ${width}x${height}`, () => {
        test.use({ viewport: { width, height } });
        test('keeps the grass and blend inside the hero without height feedback', async ({
            page,
        }) => {
            test.slow();
            await page.goto('/');
            await ready(page);
            const initial = await foreground(page);
            expect(initial.imageBottom).toBeLessThanOrEqual(initial.bottom);
            expect(initial.blendBottom).toBeLessThanOrEqual(initial.bottom);
            for (const scroll of [240, 750]) {
                await page.evaluate((y) => {
                    scrollTo(0, y);
                    dispatchEvent(new Event('resize'));
                }, scroll);
                await ready(page);
                const current = await foreground(page);
                expect(current.height).toBeCloseTo(initial.height, 0);
                expect(current.blendBottom).toBeLessThanOrEqual(current.bottom);
            }
            await page.reload();
            await ready(page);
            expect((await foreground(page)).height).toBeCloseTo(
                initial.height,
                0,
            );
        });
    });
}

test.describe('wide foreground motion preferences', () => {
    test.use({ viewport: { width: 1920, height: 933 } });
    test('reserves the full blend in static and reduced-motion modes', async ({
        page,
    }) => {
        test.slow();
        for (const mode of ['static', 'reduced'] as const) {
            await page.emulateMedia({
                reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference',
            });
            await page.goto(mode === 'static' ? '/?static' : '/');
            await ready(page);
            const bounds = await foreground(page);
            expect(bounds.blendBottom).toBeLessThanOrEqual(bounds.bottom);
        }
    });
});
