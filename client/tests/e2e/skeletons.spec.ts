import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';

test('the dashboard shows skeletons, not the empty clearing, while check-ins load', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await previewLogin(page, 'returning');
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/api\/v1\/reflections(\?|$)/, async (route) => {
        await held;
        await route.continue();
    });

    await page.goto('/dashboard');
    await expect(page.locator('[data-loading="list"]')).toBeVisible();
    await expect(page.locator('[data-loading="clearing"]')).toBeVisible();
    await expect(page.getByRole('status').first()).toHaveAttribute(
        'aria-busy',
        'true',
    );
    await expect(page.getByText('Room for your next check-in.')).toHaveCount(0);

    release();
    await expect(page.locator('[data-loading]')).toHaveCount(0);
    await expect(page.locator('[data-result-panel]')).toBeVisible();
});

test('the history page shows row skeletons until its check-ins arrive', async ({
    page,
}) => {
    await previewLogin(page, 'returning');
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/api\/v1\/reflections(\?|$)/, async (route) => {
        await held;
        await route.continue();
    });

    await page.goto('/history');
    await expect(page.locator('[data-loading="list"]')).toBeVisible();
    await expect(
        page.locator('[data-loading="list"] [data-skeleton-block]').first(),
    ).toBeVisible();

    release();
    await expect(page.locator('[data-loading]')).toHaveCount(0);
    await expect(page.locator('[data-timeline-entry]').first()).toBeVisible();
});
