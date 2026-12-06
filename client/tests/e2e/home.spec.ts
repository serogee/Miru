import { expect, test as base, type Page } from '@playwright/test';
import { waitForHero as ready } from './hero-ready';
import { previewLogin } from './setup';

const test = base.extend<{ appErrors: string[] }>({
    appErrors: [
        async ({ page, baseURL }, use) => {
            const errors: string[] = [];
            const console400Errors: string[] = [];
            const pendingChecks: Promise<void>[] = [];
            let expectedAgeGateResponses = 0;
            const origin = new URL(baseURL!).origin;
            const isAsset = (url: string, type: string) =>
                new URL(url).origin === origin &&
                ['script', 'stylesheet', 'image', 'font'].includes(type);
            page.on('pageerror', (error) => errors.push(error.message));
            page.on('console', (message) => {
                if (message.type() !== 'error') return;
                const text = message.text();
                if (/status of 400\b/.test(text)) {
                    console400Errors.push(text);
                    return;
                }
                errors.push(text);
            });
            page.on('requestfailed', (request) => {
                const failure = request.failure()?.errorText || '';
                if (
                    isAsset(request.url(), request.resourceType()) &&
                    !/ABORTED|CANCELLED|INTERRUPTED/i.test(failure)
                )
                    errors.push(`${request.url()}: ${failure}`);
            });
            page.on('response', (response) => {
                if (
                    response.status() === 400 &&
                    response.request().method() === 'POST' &&
                    new URL(response.url()).pathname === '/api/v1/checkins'
                ) {
                    pendingChecks.push(
                        response
                            .json()
                            .then((body) => {
                                if (body?.error?.requiresAgeInput === true) {
                                    expectedAgeGateResponses++;
                                }
                            })
                            .catch(() => {}),
                    );
                    return;
                }
                if (
                    response.status() >= 400 &&
                    isAsset(response.url(), response.request().resourceType())
                )
                    errors.push(`${response.url()}: HTTP ${response.status()}`);
            });
            await use(errors);
            await Promise.all(pendingChecks);
            if (console400Errors.length > expectedAgeGateResponses) {
                errors.push(
                    ...console400Errors.slice(expectedAgeGateResponses),
                );
            }
            expect(errors, 'Application and asset errors').toEqual([]);
        },
        { auto: true },
    ],
});

async function expectDestination(page: Page) {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main')).toBeVisible();
    await page.waitForLoadState('networkidle');
    const broken = await page.evaluate(async () => {
        const images = [...document.images];
        for (const image of images) image.loading = 'eager';
        await Promise.allSettled(images.map((image) => image.decode()));
        return images
            .filter((image) => image.naturalWidth === 0)
            .map((image) => image.src);
    });
    expect(broken, 'Destination artwork').toEqual([]);
}

test('loads the complete homepage and original artwork without errors', async ({
    page,
}) => {
    test.slow();
    expect((await page.goto('/'))?.status()).toBe(200);
    await ready(page);
    await expect(page).toHaveTitle('Miru');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'How are youdoing lately?',
    );
    await expect(page.locator('.step')).toHaveCount(3);
    await expect(page.locator('.slime-card')).toHaveCount(4);
    await expect(page.locator('.hero [data-depth]')).toHaveCount(10);
    const broken = await page.evaluate(async () => {
        const images = [...document.images];
        images.forEach((image) => {
            image.loading = 'eager';
        });
        await Promise.allSettled(images.map((image) => image.decode()));
        return images
            .filter((image) => image.naturalWidth === 0)
            .map((image) => image.src);
    });
    expect(broken).toEqual([]);
    await expect(page.locator('dialog')).toHaveCount(0);
});

test('direct links and refresh open the implemented destinations', async ({
    page,
}) => {
    test.slow();
    for (const route of [
        '/login',
        '/register',
        '/checkin-test',
        '/mimu',
        '/about',
        '/privacy',
        '/contact',
        '/unknown-route',
    ]) {
        expect([200, 304]).toContain((await page.goto(route))?.status());
        await expectDestination(page);
        expect([200, 304]).toContain((await page.reload())?.status());
        await expectDestination(page);
    }
});

test('all check-in CTAs navigate, and history remounts a working hero', async ({
    page,
}) => {
    test.slow();
    await page.goto('/');
    await ready(page);
    await page.waitForLoadState('networkidle');
    const ctas = page.locator('a.checkin-trigger');
    expect(await ctas.count()).toBe(3);
    for (let i = 0; i < 3; i++) {
        await ctas.nth(i).click();
        await expect(page).toHaveURL(/\/checkin(\?session=.*)?$/);
        await expect(page.locator('[data-age-gate]')).toBeVisible();
        await expectDestination(page);
        await page.goBack();
        await ready(page);
        await page.waitForLoadState('networkidle');
    }
    await expect
        .poll(async () => {
            await page.evaluate(() => {
                document.documentElement.style.scrollBehavior = 'auto';
                window.scrollTo(0, 200);
            });
            return page.locator('[data-depth="far"]').evaluate((layer) => {
                const heroTop =
                    document.querySelector('.hero')!.getBoundingClientRect()
                        .top + scrollY;
                const expected = Math.max(0, scrollY - heroTop) * 0.78;
                return Math.max(
                    Math.abs(scrollY - 200),
                    Math.abs(
                        parseFloat(
                            (layer as HTMLElement).style.getPropertyValue(
                                '--parallax-y',
                            ),
                        ) - expected,
                    ),
                );
            });
        })
        .toBeLessThan(0.5);
});

test('login, gallery and footer controls reach their implemented destinations', async ({
    page,
}) => {
    test.slow();
    const links = [
        ['.nav-actions .login-trigger', '/login'],
        ['.button-forms', '/mimu-forms'],
        ['.footer-links a[href="/about"]', '/about'],
        ['.footer-links a[href="/privacy"]', '/privacy'],
        ['.footer-links a[href="/contact"]', '/contact'],
    ];
    for (const [selector, route] of links) {
        await page.goto('/');
        await ready(page);
        await expect(page.locator('.footer-links .login-trigger')).toHaveCount(
            0,
        );
        await page.locator(selector).click();
        await expect(page).toHaveURL(new RegExp(`${route}$`));
        await expectDestination(page);
    }
});

test('section anchors, home links, and keyboard skip navigation work', async ({
    page,
    browserName,
}, testInfo) => {
    test.slow();
    await page.goto('/');
    await ready(page);
    // WebKit's default platform policy does not include links in plain Tab navigation.
    if (browserName === 'webkit')
        await page.getByRole('link', { name: 'Skip to content' }).focus();
    else await page.keyboard.press('Tab');
    await expect(page.getByText('Skip to content')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
    for (const [name, hash] of [
        ['How it works', '#how-it-works'],
        ['Meet Mimu', '#meet-mimu'],
        ['Our little story', '#about'],
    ]) {
        await page.locator('.desktop-nav').getByRole('link', { name }).click();
        await expect(page).toHaveURL(new RegExp(`${hash}$`));
        await expect
            .poll(() => page.evaluate(() => scrollY))
            .toBeGreaterThan(100);
        await expect
            .poll(() =>
                page
                    .locator('.site-header')
                    .evaluate((header) =>
                        Math.abs(header.getBoundingClientRect().top),
                    ),
            )
            .toBeLessThan(1);
        if (hash !== '#about')
            await expect
                .poll(() =>
                    page
                        .locator(hash)
                        .evaluate(
                            (section) =>
                                section.getBoundingClientRect().top -
                                document
                                    .querySelector('.site-header')!
                                    .getBoundingClientRect().bottom,
                        ),
                )
                .toBeCloseTo(16, 0);
        else
            await expect
                .poll(() =>
                    page
                        .locator('#about')
                        .evaluate((footer) =>
                            Math.abs(
                                footer.getBoundingClientRect().bottom -
                                    innerHeight,
                            ),
                        ),
                )
                .toBeLessThan(1);
    }
    await page.screenshot({
        path: testInfo.outputPath('pinned-desktop-header.png'),
        animations: 'disabled',
    });
    await page.getByRole('link', { name: 'Back to the clearing' }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('greets signed-in returning visitors on the landing hero and links to dashboard and check-in', async ({
    page,
}) => {
    await previewLogin(page, 'returning');
    await page.goto('/dashboard');
    await expect(page.locator('[data-reflection-heading]')).toBeVisible();
    const latest = (
        await (await page.request.get('/api/v1/reflections?limit=1')).json()
    ).items[0];
    await page.goto('/');
    await ready(page);
    await expect(page.locator('.hero-description')).toContainText(
        `when you met ${latest.result.name}.`,
    );
    await expect(page.locator('.speech-bubble')).toContainText(
        'I saved you a spot by the fire.',
    );
    await expect(
        page.locator('.site-header [data-header-checkin]'),
    ).toContainText('New check-in');
    const clearingLink = page.getByRole('link', { name: 'Open my clearing' });
    await expect(clearingLink).toHaveAttribute('href', '/dashboard');
    await expect(
        page.getByRole('link', { name: /Check in today/i }),
    ).toHaveAttribute('href', '/checkin-test');
    await clearingLink.click();
    await expect(page).toHaveURL(/\/dashboard$/);
});

test.describe('mobile context', () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test('mobile navigation opens accessibly and closes after selection', async ({
        page,
    }, testInfo) => {
        await page.goto('/');
        await ready(page);
        await page.getByRole('button', { name: 'Open navigation' }).click();
        await expect(
            page.getByRole('button', { name: 'Close navigation' }),
        ).toHaveAttribute('aria-expanded', 'true');
        await page
            .getByRole('navigation', { name: 'Mobile navigation' })
            .getByRole('link', { name: 'Meet Mimu' })
            .click();
        await expect(page).toHaveURL(/#meet-mimu$/);
        await expect(page.locator('#mobile-menu')).toBeHidden();
        await expect(
            page.getByRole('button', { name: 'Open navigation' }),
        ).toHaveAttribute('aria-expanded', 'false');
        await expect
            .poll(() => page.evaluate(() => scrollY))
            .toBeGreaterThan(100);
        await expect
            .poll(() =>
                page
                    .locator('.site-header')
                    .evaluate((header) =>
                        Math.abs(header.getBoundingClientRect().top),
                    ),
            )
            .toBeLessThan(1);
        await expect
            .poll(() =>
                page
                    .locator('#meet-mimu')
                    .evaluate(
                        (section) =>
                            section.getBoundingClientRect().top -
                            document
                                .querySelector('.site-header')!
                                .getBoundingClientRect().bottom,
                    ),
            )
            .toBeCloseTo(16, 0);
        await page.getByRole('button', { name: 'Open navigation' }).click();
        await expect(page.locator('#mobile-menu')).toBeVisible();
        await page.screenshot({
            path: testInfo.outputPath('pinned-mobile-header.png'),
            animations: 'disabled',
        });
        await page
            .getByRole('navigation', { name: 'Mobile navigation' })
            .getByRole('link', { name: 'How it works' })
            .click();
        await expect(page).toHaveURL(/#how-it-works$/);
        await expect(page.locator('#mobile-menu')).toBeHidden();
    });
});

test.describe('desktop scene context', () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    test('parallax preserves speeds and reflection geometry while scrolling', async ({
        page,
    }) => {
        await page.goto('/');
        await ready(page);
        await page.evaluate(() => {
            document.documentElement.style.scrollBehavior = 'auto';
            window.scrollTo(0, 240);
        });
        await expect
            .poll(() =>
                page
                    .locator('[data-depth="far"]')
                    .evaluate((layer) =>
                        parseFloat(
                            (layer as HTMLElement).style.getPropertyValue(
                                '--parallax-y',
                            ),
                        ),
                    ),
            )
            .toBeCloseTo(187.2, 0);
        const errors = await page
            .locator('[data-depth]')
            .evaluateAll((layers) =>
                layers.map((layer) => {
                    const element = layer as HTMLElement;
                    const speed = Number(element.dataset.speed);
                    return speed === 1
                        ? 0
                        : Math.abs(
                              parseFloat(
                                  element.style.getPropertyValue(
                                      '--parallax-y',
                                  ),
                              ) -
                                  240 * (1 - speed),
                          );
                }),
            );
        expect(Math.max(...errors)).toBeLessThan(1);
        await expect(page.locator('.water-reflection-window')).toHaveCSS(
            'clip-path',
            /polygon/,
        );
        await expect(page.locator('.fire-reflection')).toHaveAttribute(
            'data-proximity',
            /near|far/,
        );
    });

    test.describe('live viewport changes', () => {
        test.skip(
            ({ browserName, browser }) =>
                browserName === 'firefox' &&
                process.platform === 'win32' &&
                browser.version().startsWith('157.'),
            'Firefox 157 on this Windows host stalls on live viewport resize, including blank pages. Fixed-size contexts cover all seven layouts.',
        );
        test('scene stays registered during live viewport resize', async ({
            page,
        }) => {
            await page.goto('/');
            await ready(page);
            await page.evaluate(() => {
                document.documentElement.style.scrollBehavior = 'auto';
                window.scrollTo(0, 240);
            });
            await expect
                .poll(() =>
                    page
                        .locator('[data-depth="far"]')
                        .evaluate((layer) =>
                            parseFloat(
                                (layer as HTMLElement).style.getPropertyValue(
                                    '--parallax-y',
                                ),
                            ),
                        ),
                )
                .toBeCloseTo(187.2, 0);
            await page.setViewportSize({ width: 390, height: 844 });
            await expect
                .poll(() =>
                    page
                        .locator('[data-depth="grass1"]')
                        .evaluate((layer) =>
                            (layer as HTMLElement).style.getPropertyValue(
                                '--grass-lift',
                            ),
                        ),
                )
                .toBe('24px');
            expect(
                await page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                ),
            ).toBe(true);
        });
    });
});

test('static mode and reduced motion keep all parallax offsets at zero', async ({
    page,
}) => {
    test.slow();
    for (const mode of ['static', 'reduced'] as const) {
        await page.emulateMedia({
            reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference',
        });
        await page.goto(mode === 'static' ? '/?static' : '/');
        await ready(page);
        await page.evaluate(() => {
            document.documentElement.style.scrollBehavior = 'auto';
            window.scrollTo(0, 200);
        });
        await expect
            .poll(() =>
                page
                    .locator('[data-depth]')
                    .evaluateAll((layers) =>
                        layers.every(
                            (layer) =>
                                parseFloat(
                                    (
                                        layer as HTMLElement
                                    ).style.getPropertyValue('--parallax-y') ||
                                        '0',
                                ) === 0,
                        ),
                    ),
            )
            .toBe(true);
    }
});

for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [761, 900],
    [760, 900],
    [390, 844],
    [320, 700],
]) {
    test.describe(`responsive ${width}x${height}`, () => {
        test.use({ viewport: { width, height } });
        test('preserves composition and stable reload geometry', async ({
            page,
        }, testInfo) => {
            test.slow();
            await page.goto('/');
            await ready(page);
            expect(
                await page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                ),
                `Overflow at ${width}px`,
            ).toBe(true);
            const measurements = () =>
                page.locator('.speech-bubble').evaluate((bubble) => {
                    const b = bubble.getBoundingClientRect();
                    const actions = [
                        ...document.querySelectorAll(
                            '.hero-actions a, .hero-actions button',
                        ),
                    ];
                    const overlaps = actions.some((action) => {
                        const a = action.getBoundingClientRect();
                        return (
                            b.left < a.right &&
                            b.right > a.left &&
                            b.top < a.bottom &&
                            b.bottom > a.top
                        );
                    });
                    return { top: b.top, overlaps };
                });
            const before = await measurements();
            expect(
                before.overlaps,
                `Speech bubble overlaps actions at ${width}px`,
            ).toBe(false);
            await page.reload();
            await ready(page);
            expect(
                Math.abs((await measurements()).top - before.top),
            ).toBeLessThan(1);
            if (
                testInfo.project.name === 'chromium' &&
                [1440, 390, 320].includes(width)
            ) {
                await page.screenshot({
                    path: testInfo.outputPath(`homepage-hero-${width}.png`),
                });
                await page.screenshot({
                    path: testInfo.outputPath(`homepage-${width}.png`),
                    fullPage: true,
                });
            }
        });
    });
}

test.describe('guest header menu', () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    test('guests choose a theme and log in from the Menu, with no header theme button', async ({
        page,
    }) => {
        await page.goto('/');
        await expect(page.locator('[data-theme-toggle]')).toHaveCount(0);
        const trigger = page
            .locator('.site-header')
            .getByRole('button', { name: 'Menu', exact: true });
        await trigger.click();
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        const menu = page.getByRole('navigation', {
            name: 'Account navigation',
        });
        await expect(menu.getByRole('link', { name: 'Log in' })).toBeVisible();
        await menu.getByRole('radio', { name: 'Dark' }).click();
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
        );
        await menu.getByRole('radio', { name: 'Light' }).click();
        await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'light',
        );
    });
});

test('the landing nav keeps its section links beside the logo and marks the section in view', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await previewLogin(page, 'returning');
    await page.goto('/');
    await ready(page);
    const nav = page.locator('header nav[aria-label="Main navigation"]');
    await expect(nav.getByRole('link')).toHaveText([
        'How it works',
        'Meet Mimu',
        'Our little story',
    ]);
    const brand = page
        .locator('header')
        .getByRole('link', { name: 'Miru home' });
    const brandBox = (await brand.boundingBox())!;
    const box = (await nav.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(brandBox.x + brandBox.width);
    expect(box.x).toBeLessThan(brandBox.x + brandBox.width + 80);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(0);

    await page.evaluate(() =>
        document.getElementById('meet-mimu')!.scrollIntoView(),
    );
    await expect(nav.getByRole('link', { name: 'Meet Mimu' })).toHaveAttribute(
        'aria-current',
        'page',
    );
    await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect(
        nav.getByRole('link', { name: 'Our little story' }),
    ).toHaveAttribute('aria-current', 'page');

    await page.goto('/dashboard');
    await expect(nav.getByRole('link')).toHaveText([
        'Clearing',
        'Mimu forms',
        'Settings',
    ]);
});
