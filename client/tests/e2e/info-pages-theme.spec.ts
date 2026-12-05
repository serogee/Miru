import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';

test('guests start on mixed, can switch themes without an account, reload without flashing, and follow system preference', async ({
    page,
}) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/about');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'mixed');
    await expect(page.getByRole('main')).toHaveAttribute(
        'data-about-theme',
        'mixed',
    );

    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('radio', { name: 'System' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('main')).toHaveAttribute(
        'data-about-theme',
        'dark',
    );

    await page.getByRole('radio', { name: 'Light' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('main')).toHaveAttribute(
        'data-about-theme',
        'light',
    );

    await page.addInitScript(() => {
        const record = () => {
            if (document.readyState === 'interactive') {
                (
                    window as unknown as { __initialTheme?: string | null }
                ).__initialTheme =
                    document.documentElement.getAttribute('data-theme');
            }
        };
        document.addEventListener('readystatechange', record);
    });
    await page.reload();
    const initialTheme = await page.evaluate(
        () =>
            (window as unknown as { __initialTheme?: string | null })
                .__initialTheme,
    );
    expect(initialTheme).toBe('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('saving theme in settings persists across reload and applies site-wide across main pages', async ({
    page,
}) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await previewLogin(page);

    await page.goto('/settings');
    const mixedRadio = page.getByRole('radio', { name: 'Mixed' });
    const darkRadio = page.getByRole('radio', { name: 'Dark' });
    const lightRadio = page.getByRole('radio', { name: 'Light' });
    await expect(mixedRadio).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'mixed');

    await darkRadio.click();
    await expect(darkRadio).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByRole('status')).toContainText('Preferences saved');

    await page.reload();
    await expect(darkRadio).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(
        (await (await page.request.get('/api/v1/account')).json()).preferences
            .theme,
    ).toBe('dark');

    await page.goto('/dashboard');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const darkCardBg = await page
        .locator('[aria-label="Overview statistics"]')
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(darkCardBg).toBe('rgb(13, 55, 59)');

    await page.goto('/about');
    await expect(page.getByRole('main')).toHaveAttribute(
        'data-about-theme',
        'dark',
    );
    await expect(
        page.getByText('28 check-in questions', { exact: true }),
    ).toBeVisible();
    await expect(
        page.getByRole('img', { name: 'Animated blue Mimu mascot.' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: '@serogee' })).toBeVisible();
    await expect(page.getByRole('link', { name: '@lazyroldy' })).toBeVisible();
    await expect(page.getByRole('link', { name: '@FrnzV' })).toBeVisible();

    await page.goto('/privacy');
    await expect(page.getByRole('main')).toHaveAttribute(
        'data-privacy-theme',
        'dark',
    );
    const highlights = page.locator('[aria-label="Privacy highlights"] > div');
    await expect(highlights).toHaveCount(3);
    const boxes = await highlights.evaluateAll((nodes) =>
        nodes.map((node) => {
            const rect = node.getBoundingClientRect();
            return {
                width: Math.round(rect.width),
                height: Math.round(rect.height),
            };
        }),
    );
    expect(Math.abs(boxes[0]!.width - boxes[1]!.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(boxes[1]!.width - boxes[2]!.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(boxes[0]!.height - boxes[1]!.height)).toBeLessThanOrEqual(
        2,
    );
    expect(Math.abs(boxes[1]!.height - boxes[2]!.height)).toBeLessThanOrEqual(
        2,
    );

    await page.goto('/contact');
    await expect(page.getByRole('main')).toHaveAttribute(
        'data-contact-theme',
        'dark',
    );
    await expect(page.getByText('miru.mimu.dev@gmail.com')).toBeVisible();
    await page
        .getByRole('textbox', { name: 'Message' })
        .fill('Testing dark mode contact form.');
    await page.getByRole('button', { name: 'Send note' }).click();
    await expect(
        page.getByRole('link', { name: 'Use my email app' }),
    ).toHaveAttribute(
        'href',
        /mailto:miru\.mimu\.dev@gmail\.com\?subject=%5BMiru%20-%20General%5D/,
    );

    await page.goto('/references');
    await expect(page.getByRole('main')).toHaveAttribute(
        'data-references-theme',
        'dark',
    );
    await expect(
        page.getByRole('heading', { name: 'References & scoring.' }),
    ).toBeVisible();
    await expect(page.locator('[data-placeholder-notice]')).toHaveCount(0);
    await expect(
        page.locator('[data-reference-group="miru-weekly-v1-pediatric"]'),
    ).toBeVisible();
    await expect(
        page.locator('[data-reference-group="miru-weekly-v1-adult"]'),
    ).toBeVisible();
    await expect(page.locator('[data-methodology-boundary]')).toBeVisible();
    await expect(page.locator('[data-permission-note]')).toBeVisible();

    await page.goto('/settings');
    await mixedRadio.click();
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByRole('status')).toContainText('Preferences saved');

    await page.goto('/dashboard');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'mixed');
    const mixedCardBg = await page
        .locator('[aria-label="Overview statistics"]')
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(mixedCardBg).toBe('rgb(244, 243, 223)');
    const mixedHeaderForest = await page
        .locator('header')
        .first()
        .evaluate((el) =>
            getComputedStyle(el).getPropertyValue('--color-forest').trim(),
        );
    expect(mixedHeaderForest).toBe('#092f33');

    await page.goto('/settings');
    await lightRadio.click();
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByRole('status')).toContainText('Preferences saved');

    await page.goto('/dashboard');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const lightCardBg = await page
        .locator('[aria-label="Overview statistics"]')
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(lightCardBg).toBe('rgb(251, 250, 240)');
    const lightHeaderForest = await page
        .locator('header')
        .first()
        .evaluate((el) =>
            getComputedStyle(el).getPropertyValue('--color-forest').trim(),
        );
    expect(lightHeaderForest).toBe('#e6ebd6');
    const artBg = await page
        .locator('[data-dashboard-frame]')
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(artBg).toBe('rgb(9, 47, 51)');
});

test('contact form opens Gmail compose in a new tab with encoded note details', async ({
    context,
    page,
}) => {
    await context.route('https://mail.google.com/**', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'text/html',
            body: '<!doctype html><title>Gmail stub</title>',
        });
    });

    await page.goto('/contact');
    await page.getByRole('button', { name: 'Bug' }).click();
    await page.getByLabel(/Email address/i).fill('camper@example.com');
    await page
        .getByRole('textbox', { name: 'Message' })
        .fill('Campfire sparks look great.');
    await page.getByRole('button', { name: 'Send note' }).click();

    await expect(
        page.getByRole('link', { name: 'Open in Outlook' }),
    ).toBeVisible();
    const [popup] = await Promise.all([
        context.waitForEvent('page'),
        page.getByRole('link', { name: 'Open in Gmail' }).click(),
    ]);
    await popup.waitForLoadState('domcontentloaded');
    const composeUrl = new URL(popup.url());
    expect(composeUrl.origin + composeUrl.pathname).toBe(
        'https://mail.google.com/mail/',
    );
    expect(composeUrl.searchParams.get('to')).toBe('miru.mimu.dev@gmail.com');
    expect(composeUrl.searchParams.get('su')).toBe('[Miru - Bug]');
    expect(composeUrl.searchParams.get('body')).toBe(
        'Campfire sparks look great.\n\nReply-to: camper@example.com',
    );
    await popup.close();
});

test.describe('mobile info pages', () => {
    test.use({ viewport: { width: 360, height: 780 } });

    test('redesigned info pages fit mobile viewports without horizontal overflow', async ({
        page,
    }) => {
        for (const route of ['/about', '/privacy', '/contact', '/references']) {
            await page.goto(route);
            await expect(page.locator('#main')).toBeVisible();
            const overflow = await page.evaluate(
                () =>
                    document.documentElement.scrollWidth -
                    document.documentElement.clientWidth,
            );
            expect(overflow, `${route} overflow at 360px`).toBeLessThanOrEqual(
                1,
            );
        }
    });
});
