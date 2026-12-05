import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';

test('the history timeline opens entries, steps through them and filters by form', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await previewLogin(page);
    const history = (
        await (await page.request.get('/api/v1/reflections?limit=50')).json()
    ).items as {
        id: string;
        entryDate: string;
        result: { code: string | null };
    }[];
    await page.goto('/dashboard');
    await page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name: 'History', exact: true })
        .click();
    await expect(page).toHaveURL(/\/history$/);

    const entries = page.locator('[data-timeline-entry]');
    await expect(entries).toHaveCount(history.length);
    await expect(page.locator('[data-week-label]').first()).toBeVisible();

    const newest = entries.first();
    await newest.hover();
    await expect(page.locator('[data-recall-window]')).toBeVisible();
    await newest.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Newer' })).toBeDisabled();
    const firstDay = await dialog
        .locator('p.font-semibold')
        .first()
        .textContent();
    await page.keyboard.press('ArrowRight');
    await expect(dialog.locator('p.font-semibold').first()).not.toHaveText(
        firstDay!,
    );
    await expect(dialog.getByRole('button', { name: 'Newer' })).toBeEnabled();
    await page.keyboard.press('ArrowLeft');
    await expect(dialog.locator('p.font-semibold').first()).toHaveText(
        firstDay!,
    );
    await dialog.getByRole('button', { name: 'Older' }).click();
    await expect(dialog.locator('p.font-semibold').first()).not.toHaveText(
        firstDay!,
    );
    await expect(dialog.getByRole('button', { name: 'Newer' })).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    const code = history.find((item) => item.result.code)!.result.code!;
    await page.locator(`[data-form-chip="${code}"]`).click();
    await expect(entries).toHaveCount(
        history.filter((item) => item.result.code === code).length,
    );
    await page.locator(`[data-form-chip="${code}"]`).click();
    await expect(entries).toHaveCount(history.length);
});
