import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';

test('guests can explore Clearing Pulse from the landing preview and AccountMenu on desktop and mobile', async ({
    page,
}) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const preview = page.locator('[data-clearing-pulse-preview]');
    await expect(preview).toBeVisible();
    await expect(
        preview.getByRole('link', { name: /Explore Clearing Pulse/i }),
    ).toBeVisible();
    await preview
        .getByRole('link', { name: /Explore Clearing Pulse/i })
        .click();

    await expect(page).toHaveURL(/\/pulse$/);
    await expect(
        page.getByRole('heading', { level: 1, name: 'Clearing Pulse' }),
    ).toBeVisible();
    await expect(page.locator('[data-pulse-demo-badge]')).toBeVisible();
    await expect(page.locator('[data-pulse-field-note]')).toBeVisible();
    await expect(page.locator('[data-pulse-weather-wave] svg')).toBeVisible();
    await expect(page.locator('[data-pulse-radar] svg')).toBeVisible();
    await expect(
        page.locator('[data-pulse-drift-flow] svg[role="img"]'),
    ).toBeVisible();

    // Chart SVGs must not inherit global icon stroke onto hit rects or labels.
    const chartStrokes = await page.evaluate(() => {
        const waveRect = document.querySelector(
            '[data-pulse-weather-wave] svg rect',
        );
        const driftText = document.querySelector(
            '[data-pulse-drift-flow] svg[role="img"] text',
        );
        return {
            waveRect: waveRect ? getComputedStyle(waveRect).stroke : null,
            driftText: driftText ? getComputedStyle(driftText).stroke : null,
        };
    });
    expect(chartStrokes).toEqual({ waveRect: 'none', driftText: 'none' });

    // Hovering a Weather Wave column shows the floating tooltip card.
    await expect(page.locator('[data-wave-tooltip]')).toHaveCount(0);
    await page
        .locator('[data-pulse-weather-wave] svg rect.cursor-pointer')
        .first()
        .hover();
    await expect(page.locator('[data-wave-tooltip]')).toBeVisible();
    await expect(page.locator('[data-wave-tooltip]')).toContainText(
        'check-ins in rolling window',
    );

    // Hovering a drift ribbon shows the floating tooltip with both start and end shares.
    await expect(page.locator('[data-drift-tooltip]')).toHaveCount(0);
    await page
        .locator('[data-pulse-drift-flow] svg[role="img"] path')
        .first()
        .hover();
    await expect(page.locator('[data-drift-tooltip]')).toBeVisible();
    await expect(page.locator('[data-drift-tooltip]')).toContainText(
        'of starting group',
    );
    await expect(page.locator('[data-drift-tooltip]')).toContainText(
        'of ending group',
    );

    // Switch Weather Wave release norms and Drift Flow dimensions & scope.
    const pediatricResponse = page.waitForResponse(
        (response) =>
            response.ok() &&
            response.url().includes('/api/v1/pulse?') &&
            response.url().includes('release=pediatric'),
    );
    await page.getByRole('button', { name: '13-17 norms' }).click();
    await pediatricResponse;
    await expect(
        page.getByRole('button', { name: '13-17 norms' }),
    ).toHaveAttribute('aria-pressed', 'true');

    const threeTraitDriftResponse = page.waitForResponse(
        (response) =>
            response.ok() &&
            response.url().includes('/api/v1/pulse/drift?') &&
            response.url().includes('feelings'),
    );
    await page
        .locator('[data-pulse-drift-flow]')
        .getByRole('button', { name: 'Feelings', exact: true })
        .click();
    await threeTraitDriftResponse;
    await expect(page.locator('[data-pulse-drift-flow]')).toContainText(
        'Traits (3/4):',
    );
    await expect(page.locator('[data-pulse-drift-flow]')).toHaveAttribute(
        'aria-busy',
        'false',
    );
    await expect(
        page.locator('[data-pulse-drift-flow] svg[role="img"]'),
    ).toBeVisible();

    // Add a starting filter via dropdown (must not grow page height), override with opposite, and clear.
    const heightBeforeMenu = await page.evaluate(
        () => document.documentElement.scrollHeight,
    );
    await page.getByRole('button', { name: /Add filter/i }).click();
    await expect(
        page.getByRole('menu', { name: 'Add starting filter' }),
    ).toBeVisible();
    const heightWithMenu = await page.evaluate(
        () => document.documentElement.scrollHeight,
    );
    expect(heightWithMenu).toBe(heightBeforeMenu);
    await page.getByRole('menuitem', { name: 'Rest: Sleepy' }).click();
    await expect(page.locator('[data-drift-filter-pill="rest"]')).toContainText(
        'Rest: Sleepy',
    );
    await page.getByRole('button', { name: /Add filter/i }).click();
    await page.getByRole('menuitem', { name: 'Rest: Rested' }).click();
    await expect(page.locator('[data-drift-filter-pill="rest"]')).toContainText(
        'Rest: Rested',
    );
    await page
        .getByRole('button', { name: 'Remove Rest: Rested filter' })
        .click();
    await expect(page.locator('[data-drift-filter-pill="rest"]')).toHaveCount(
        0,
    );

    await page.getByRole('button', { name: 'My drifts' }).click();
    await expect(
        page.getByRole('link', { name: /Log in to view My drifts/i }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Clearing', exact: true }).click();
    await expect(
        page.locator('[data-pulse-drift-flow] svg[role="img"]'),
    ).toBeVisible();

    // Check zero horizontal overflow on desktop and mobile.
    const desktopOverflow = await page.evaluate(
        () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
    );
    expect(desktopOverflow).toBe(false);

    await page.setViewportSize({ width: 360, height: 780 });
    const mobileOverflow = await page.evaluate(
        () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
    );
    expect(mobileOverflow).toBe(false);

    // AccountMenu contains Clearing Pulse link for guests too.
    await page.locator('[data-account-menu-trigger]').click();
    await expect(
        page.getByRole('link', { name: 'Clearing Pulse' }).first(),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
});

test('signed-in users can opt out of Clearing Pulse in Settings and persist the choice', async ({
    page,
}) => {
    await previewLogin(page, 'returning');
    await page.goto('/settings');
    const optOut = page.getByRole('switch', {
        name: /Don't include my check-ins in Clearing Pulse/i,
    });
    await expect(optOut).toBeVisible();
    await expect(optOut).toHaveAttribute('aria-checked', 'false');

    await optOut.click();
    await expect(optOut).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByText('Preferences saved.')).toBeVisible();

    await page.reload();
    await expect(
        page.getByRole('switch', {
            name: /Don't include my check-ins in Clearing Pulse/i,
        }),
    ).toHaveAttribute('aria-checked', 'true');
});
