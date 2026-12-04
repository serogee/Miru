import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';

test('saving Dark mode in settings persists across reload and themes /about, /privacy, and /contact', async ({
    page,
}) => {
    await previewLogin(page);

    await page.goto('/about');
    await expect(page.getByRole('main')).toHaveAttribute(
        'data-about-theme',
        'light',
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

    await page.goto('/settings');
    const toggle = page.getByRole('switch', { name: /Dark mode/i });
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await expect(toggle).toBeChecked();
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByRole('status')).toContainText('Preferences saved');

    await page.reload();
    await expect(toggle).toBeChecked();
    expect(
        (await (await page.request.get('/api/v1/account')).json()).preferences
            .theme,
    ).toBe('dark');

    await page.goto('/about');
    await expect(page.getByRole('main')).toHaveAttribute(
        'data-about-theme',
        'dark',
    );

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
        page.getByRole('link', { name: 'Open email draft' }),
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
