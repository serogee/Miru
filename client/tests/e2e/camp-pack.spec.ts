import { expect, test } from '@playwright/test';
import { createPreview, previewLogin } from './setup';

test('the Camp Pack tries items on for free, unlocks with Dew and sets the daily outfit', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await previewLogin(page);
    await page.goto('/dashboard');
    await page.locator('[data-dew-pill]').click();
    await expect(page).toHaveURL(/\/camp-pack$/);
    const balance = page.locator('[data-camp-balance]');
    await expect(balance).toHaveText('50 Dew');
    const wearToday = page.locator('[data-wear-today]');
    await expect(wearToday).toBeDisabled();
    await expect(wearToday).toContainText('Check in first');

    await page.getByRole('tab', { name: 'Pond Finds' }).click();

    // Header stays sticky at the top and Try-on Mimu stays pinned cleanly below it.
    await page.evaluate(() =>
        window.scrollTo({ top: 500, behavior: 'instant' }),
    );
    await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThanOrEqual(500);
    const headerBox = await page.locator('header').first().boundingBox();
    expect(headerBox).not.toBeNull();
    expect(Math.abs(headerBox!.y)).toBeLessThanOrEqual(1);
    const tryOnBox = await page
        .getByRole('region', { name: 'Try-on' })
        .boundingBox();
    expect(tryOnBox).not.toBeNull();
    expect(tryOnBox!.y).toBeGreaterThanOrEqual(90);
    expect(tryOnBox!.y).toBeLessThanOrEqual(130);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    // All badge cards share a constant width and height across the shelf.
    const badgeSizes = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-badge]')).map((el) => {
            const rect = el.getBoundingClientRect();
            return {
                width: Math.round(rect.width),
                height: Math.round(rect.height),
            };
        }),
    );
    expect(badgeSizes.length).toBeGreaterThan(1);
    for (const size of badgeSizes) {
        expect(Math.abs(size.width - badgeSizes[0]!.width)).toBeLessThanOrEqual(
            1,
        );
        expect(
            Math.abs(size.height - badgeSizes[0]!.height),
        ).toBeLessThanOrEqual(1);
    }

    const sprout = page.locator('[data-item="clover-sprout"]');
    await sprout.getByRole('button', { name: /Clover Sprout/ }).click();
    await expect(
        sprout.getByRole('button', { name: /Clover Sprout/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(balance).toHaveText('50 Dew');
    const wear = page.getByRole('button', { name: 'Wear on each new day' });
    await expect(wear).toBeDisabled();

    await sprout.getByRole('button', { name: 'Unlock for 25 Dew' }).click();
    await expect(balance).toHaveText('25 Dew');
    await expect(page.locator('[data-dew-pill]')).toHaveText('25 Dew');
    await expect(
        page.getByText(/25 Dew when you open last week's recap/i),
    ).toBeVisible();
    await expect(
        page.locator('[data-item="leaf-hood"]').getByRole('button', {
            name: 'Unlock for 40 Dew',
        }),
    ).toBeDisabled();

    await wear.click();
    await expect(
        page.getByRole('status').filter({ hasText: 'each new day' }),
    ).toBeVisible();
    const wallet = await (await page.request.get('/api/v1/wallet')).json();
    expect(wallet.defaultOutfit).toEqual({ head: 'clover-sprout' });
    expect(wallet.owned).toContain('clover-sprout');

    await page.getByRole('tab', { name: 'Your Camp Pack' }).click();
    await expect(page.locator('[data-item="clover-sprout"]')).toBeVisible();
    await page.getByRole('button', { name: 'Classic Mimu' }).click();
    await wear.click();
    await expect
        .poll(
            async () =>
                (await (await page.request.get('/api/v1/wallet')).json())
                    .defaultOutfit,
        )
        .toBe(null);

    await page.goto('/');
    await expect(page.locator('[data-dew-pill]')).toHaveText('25 Dew');
});

test('Outfit of the Day updates today without changing default and links from met Mimu forms', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await previewLogin(page, 'first');

    const { url } = await createPreview(page);
    await page.goto(url);
    await page
        .getByRole('button', { name: 'Save this check-in', exact: true })
        .click();
    await expect(page.locator('[data-reward-notice]')).toBeVisible();

    const metResponse = await (
        await page.request.get('/api/v1/met-forms')
    ).json();
    expect(metResponse.codes.length).toBe(1);
    const metCode = metResponse.codes[0] as string;

    await page.goto('/mimu-forms');
    await expect(page.locator('[data-met-form-tag]')).toHaveCount(1);
    await expect(page.locator('[data-met-form-tag]')).toHaveText(
        "You've met this one",
    );
    await expect(
        page.locator('#still-taking-shape [data-open-progression] > div'),
    ).toHaveCount(4);
    await expect(
        page.locator('#still-taking-shape [data-open-cues] > div'),
    ).toHaveCount(4);

    await page.goto(`/mimu-forms/${metCode.toLowerCase()}`);
    await expect(page.locator('[data-met-form-tag]')).toHaveText(
        "You've met this one",
    );
    await page.locator('[data-try-form-outfits]').click();
    await expect(page).toHaveURL(new RegExp(`/camp-pack\\?form=${metCode}$`));
    await expect(
        page.getByRole('combobox', { name: 'Try on as form' }),
    ).toHaveAttribute('data-value', metCode);

    await page
        .locator('[data-item="acorn-cap"]')
        .getByRole('button', { name: /Acorn Cap/ })
        .click();
    const wearToday = page.locator('[data-wear-today]');
    await expect(wearToday).toBeEnabled();
    await expect(wearToday).toContainText('Wear today');
    await wearToday.click();
    await expect(
        page.getByRole('status').filter({ hasText: "today's Mimu outfit" }),
    ).toBeVisible();

    const history = await (
        await page.request.get('/api/v1/reflections?limit=5')
    ).json();
    const todaySaved = history.items.find(
        (item: { sample: boolean }) => !item.sample,
    );
    expect(todaySaved.outfit).toEqual({ head: 'acorn-cap' });
    const wallet = await (await page.request.get('/api/v1/wallet')).json();
    expect(wallet.defaultOutfit).toBe(null);
});
