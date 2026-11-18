import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';

test('a late questionnaire preference response cannot restore signed-in UI after logout', async ({
    page,
}) => {
    await previewLogin(page);
    await page.goto('/checkin');
    await expect(page.getByRole('radio')).toHaveCount(5);
    let release!: () => void;
    let requested!: () => void;
    const held = new Promise<void>((resolve) => {
        release = resolve;
    });
    const started = new Promise<void>((resolve) => {
        requested = resolve;
    });
    await page.route('**/api/v1/preferences', async (route) => {
        const response = await route.fetch();
        requested();
        await held;
        await route.fulfill({ response });
    });
    try {
        await page.getByRole('switch', { name: 'Auto-next' }).uncheck();
        await started;
        await page.getByRole('button', { name: 'Exit', exact: true }).click();
        await page
            .getByRole('button', { name: 'Exit now', exact: true })
            .click();
        await page.locator('summary').filter({ hasText: 'Menu' }).click();
        await page.getByRole('button', { name: 'Sign out of demo' }).click();
        const login = page.getByRole('link', {
            name: 'Log in to a test account',
            exact: true,
        });
        await expect(login).toBeVisible();
        const delivered = page.waitForResponse((response) =>
            response.url().endsWith('/preferences'),
        );
        release();
        await (await delivered).finished();
        await page.evaluate(
            () =>
                new Promise<void>((resolve) =>
                    requestAnimationFrame(() =>
                        requestAnimationFrame(() => resolve()),
                    ),
                ),
        );
        await expect(login).toBeVisible();
        await expect(page.locator('aside li')).toHaveCount(0);
        await expect(page.getByRole('dialog')).toHaveCount(0);
    } finally {
        release();
    }
});
