import { expect, type Page } from '@playwright/test';

export async function waitForHero(page: Page) {
    await page.locator('.hero').waitFor({ state: 'attached' });
    await page.evaluate(async () => {
        await Promise.allSettled([
            document.fonts.ready,
            ...Array.from(
                document.querySelectorAll<HTMLImageElement>('.hero-world img'),
                (image) => image.decode(),
            ),
        ]);
    });
    await expect(page.locator('.hero')).not.toHaveClass(/scene-initializing/);
}
