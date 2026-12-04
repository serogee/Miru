import { previewLogin, selectOption } from './setup';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1280, height: 600 },
    { width: 960, height: 430 },
    { width: 768, height: 1024 },
    { width: 844, height: 390 },
    { width: 320, height: 568 },
    { width: 360, height: 640 },
    { width: 390, height: 844 },
]) {
    test.describe(`${viewport.width}x${viewport.height} clearing`, () => {
        test.use({ viewport });
        test('seven statistics and reflection controls fit the fixed main panel', async ({
            page,
        }, testInfo) => {
            const session = await (
                await page.request.post('/api/v1/checkins', {
                    data: { ageYears: 16 },
                })
            ).json();
            const preview = await (
                await page.request.post(
                    `/api/v1/checkins/${session.id}/submit`,
                    {
                        data: {
                            answers: session.questions.map(
                                (q: {
                                    id: string;
                                    choices: { id: string }[];
                                }) => ({
                                    questionId: q.id,
                                    choiceId: q.choices[2].id,
                                }),
                            ),
                            note: 'A week to remember.',
                            expectedRevision: session.revision,
                            idempotencyKey: 'dashboard-layout-preview',
                        },
                    },
                )
            ).json();
            await page.goto(
                `/dashboard?session=${session.id}&preview=${preview.previewId}`,
            );
            await expect(page.locator('[data-stat-row]')).toHaveCount(7);
            const camp = await page.evaluate(async () => {
                const background = document.querySelector<HTMLImageElement>(
                    '[data-camp-background]',
                )!;
                // A still Mimu is an img and an animated one is a canvas.
                const portrait = document.querySelector<HTMLElement>(
                    '[data-clearing-scene] :is(img, canvas)',
                )!;
                await Promise.all([
                    background.decode(),
                    portrait instanceof HTMLImageElement && portrait.decode(),
                ]);
                await new Promise((resolve) =>
                    requestAnimationFrame(() => requestAnimationFrame(resolve)),
                );
                const field = background.getBoundingClientRect();
                const frame = document
                    .querySelector('[data-dashboard-frame]')!
                    .getBoundingClientRect();
                const character = portrait.getBoundingClientRect();
                const shadow = document
                    .querySelector('[data-ground-shadow]')!
                    .getBoundingClientRect();
                const scale = Math.max(
                    field.width / background.naturalWidth,
                    field.height / background.naturalHeight,
                );
                const imageLeft =
                    field.left +
                    (field.width - background.naturalWidth * scale) / 2;
                const imageTop =
                    field.bottom - background.naturalHeight * scale;
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = 1;
                const context = canvas.getContext('2d')!;
                const sampleX = Math.max(
                    0,
                    Math.min(
                        background.naturalWidth - 1,
                        Math.floor(
                            (character.left + character.width / 2 - imageLeft) /
                                scale,
                        ),
                    ),
                );
                const sampleY = Math.max(
                    0,
                    Math.min(
                        background.naturalHeight - 1,
                        Math.floor((character.bottom - 1 - imageTop) / scale),
                    ),
                );
                context.drawImage(
                    background,
                    sampleX,
                    sampleY,
                    1,
                    1,
                    0,
                    0,
                    1,
                    1,
                );
                return {
                    left: field.left,
                    right: field.right,
                    top: field.top,
                    bottom: field.bottom,
                    frame: {
                        left: frame.left,
                        right: frame.right,
                        top: frame.top,
                        bottom: frame.bottom,
                    },
                    groundAlpha: context.getImageData(0, 0, 1, 1).data[3],
                    feet: character.bottom,
                    shadow: shadow.bottom,
                };
            });
            expect(camp.left).toBeCloseTo(camp.frame.left, 2);
            expect(camp.top).toBeCloseTo(camp.frame.top, 2);
            expect(camp.right).toBeCloseTo(camp.frame.right, 2);
            expect(camp.bottom).toBeCloseTo(camp.frame.bottom, 2);
            expect(camp.groundAlpha).toBeGreaterThanOrEqual(240);
            expect(Math.abs(camp.feet - camp.shadow)).toBeLessThanOrEqual(12);
            await expect(
                page.getByText('Your little clearing.', { exact: true }),
            ).toHaveCount(0);
            await expect(page.locator('[data-reflection-date]')).toContainText(
                '(Unsaved)',
            );
            const identity = page.locator('[data-reflection-heading]');
            await expect(
                identity.getByRole('button', {
                    name: 'About this result',
                    exact: true,
                }),
            ).toBeInViewport({ ratio: 1 });
            const infoAlignment = await identity.evaluate((header) => {
                const code = header
                    .querySelector('[aria-label="Check-in code"]')!
                    .getBoundingClientRect();
                const icon = header
                    .querySelector('button svg')!
                    .getBoundingClientRect();
                const button = header
                    .querySelector('button')!
                    .getBoundingClientRect();
                return {
                    codeY: code.top + code.height / 2,
                    iconY: icon.top + icon.height / 2,
                    right: header.getBoundingClientRect().right,
                    buttonRight: button.right,
                };
            });
            expect(infoAlignment.iconY).toBeCloseTo(infoAlignment.codeY, 1);
            expect(infoAlignment.buttonRight).toBeCloseTo(
                infoAlignment.right,
                1,
            );
            if (viewport.width < 640) {
                await expect(
                    page.getByRole('heading', {
                        name: preview.reflection.result.name,
                        exact: true,
                    }),
                ).toBeVisible();
                const portrait = page.locator(
                    '[data-clearing-scene] :is(img, canvas)',
                );
                await expect(portrait).toBeInViewport({ ratio: 1 });
                expect((await portrait.boundingBox())!.height).toBeGreaterThan(
                    150,
                );
                await expect(
                    page.getByRole('region', {
                        name: 'Overview statistics',
                        exact: true,
                    }),
                ).not.toBeVisible();
                await expect(
                    page.locator('header [data-header-checkin]'),
                ).toBeHidden();
                await page.locator('[data-account-menu-trigger]').click();
                const menuCheckin = page.locator(
                    'nav[aria-label="Account navigation"] [data-menu-checkin]',
                );
                await expect(menuCheckin).toBeVisible();
                await expect(menuCheckin).toHaveText(/New check-in/);
                await page.keyboard.press('Escape');
                await page.screenshot({
                    path: testInfo.outputPath('clearing-collapsed.png'),
                });
                const handle = page.getByRole('button', {
                    name: 'Expand result panel',
                    exact: true,
                });
                const box = (await handle.boundingBox())!;
                await page.mouse.move(
                    box.x + box.width / 2,
                    box.y + box.height / 2,
                );
                await page.mouse.down();
                await page.mouse.move(box.x + box.width / 2, box.y - 70, {
                    steps: 6,
                });
                await page.mouse.up();
                await expect(
                    page.getByRole('button', {
                        name: 'Collapse result panel',
                        exact: true,
                    }),
                ).toHaveAttribute('aria-expanded', 'true');
            }
            const geometry = await page.locator('main').evaluate((main) => {
                const bounds = main.getBoundingClientRect();
                const headingBottom = main
                    .querySelector('h1')!
                    .getBoundingClientRect().bottom;
                const statistics = main
                    .querySelector('[aria-label="Overview statistics"]')!
                    .getBoundingClientRect();
                const actionsTop = main
                    .querySelector('[data-reflection-actions]')!
                    .getBoundingClientRect().top;
                const ai = main
                    .querySelector('[aria-label="AI features"]')!
                    .getBoundingClientRect();
                const rows = [...main.querySelectorAll('[data-stat-row]')].map(
                    (e) => {
                        const r = e.getBoundingClientRect();
                        return {
                            top: r.top,
                            bottom: r.bottom,
                            left: r.left,
                            right: r.right,
                        };
                    },
                );
                return {
                    rows,
                    headingBottom,
                    statisticsTop: statistics.top,
                    statisticsBottom: statistics.bottom,
                    statisticsLeft: statistics.left,
                    statisticsRight: statistics.right,
                    aiLeft: ai.left,
                    aiRight: ai.right,
                    aiTop: ai.top,
                    aiBottom: ai.bottom,
                    actionsTop,
                    top: bounds.top,
                    bottom: bounds.bottom,
                    mainHeight: main.clientHeight,
                    mainContent: main.scrollHeight,
                    overflow: getComputedStyle(main).overflowY,
                    pageHeight: document.documentElement.scrollHeight,
                    pageWidth: document.documentElement.scrollWidth,
                    width: innerWidth,
                    height: innerHeight,
                };
            });
            expect(geometry.pageHeight).toBeLessThanOrEqual(
                geometry.height + 1,
            );
            expect(geometry.pageWidth).toBeLessThanOrEqual(geometry.width);
            expect(geometry.mainContent).toBeLessThanOrEqual(
                geometry.mainHeight + 1,
            );
            expect(['auto', 'scroll']).not.toContain(geometry.overflow);
            expect(geometry.statisticsTop).toBeGreaterThanOrEqual(
                geometry.headingBottom,
            );
            expect(geometry.statisticsBottom).toBeLessThanOrEqual(
                geometry.actionsTop,
            );
            expect(geometry.aiLeft).toBeCloseTo(geometry.statisticsLeft, 1);
            expect(geometry.aiRight).toBeCloseTo(geometry.statisticsRight, 1);
            expect(geometry.aiTop).toBeGreaterThanOrEqual(
                geometry.statisticsBottom,
            );
            if (viewport.width > 760) {
                const headerOrder = await page.evaluate(() => {
                    const account = document
                        .querySelector('[data-account-menu-trigger]')!
                        .getBoundingClientRect();
                    const checkin = document
                        .querySelector('header [data-header-checkin]')!
                        .getBoundingClientRect();
                    return {
                        accountRight: account.right,
                        checkinLeft: checkin.left,
                    };
                });
                expect(headerOrder.checkinLeft).toBeGreaterThanOrEqual(
                    headerOrder.accountRight,
                );
            }
            if (viewport.width >= 640) {
                expect(geometry.aiBottom).toBeLessThanOrEqual(
                    geometry.actionsTop,
                );
                const portrait = (await page
                    .locator('[data-clearing-scene] :is(img, canvas)')
                    .boundingBox())!;
                const tools = page.getByRole('navigation', {
                    name: 'Reflection tools',
                });
                await expect(tools).toBeVisible();
                const row = await tools.evaluate((node) => {
                    const { x, y, width } = node.getBoundingClientRect();
                    return { x, y, width };
                });
                if (viewport.height <= 520)
                    expect(portrait.height).toBeGreaterThan(120);
                expect(row.y).toBeGreaterThanOrEqual(
                    portrait.y + portrait.height - 8,
                );
                const tops = await tools
                    .locator('button')
                    .evaluateAll((nodes) =>
                        nodes.map((node) => node.getBoundingClientRect().top),
                    );
                expect(
                    Math.max(...tops) - Math.min(...tops),
                ).toBeLessThanOrEqual(0.5);
                const leftAction = (await page
                    .getByRole('link', { name: 'Review answers', exact: true })
                    .boundingBox())!;
                const rightAction = (await page
                    .getByRole('button', {
                        name: 'Log in to save',
                        exact: true,
                    })
                    .boundingBox())!;
                expect(leftAction.x + leftAction.width).toBeLessThanOrEqual(
                    rightAction.x + 1,
                );
                expect(rightAction.x + rightAction.width).toBeLessThanOrEqual(
                    row.x + 1,
                );
                expect(
                    Math.abs(row.x - geometry.statisticsLeft),
                ).toBeLessThanOrEqual(1);
                expect(
                    Math.abs(row.x + row.width - geometry.statisticsRight),
                ).toBeLessThanOrEqual(1);
                await tools
                    .getByRole('button', { name: 'Trends', exact: true })
                    .click();
                await expect(
                    page.getByRole('dialog').getByRole('link', {
                        name: 'Log in to continue',
                        exact: true,
                    }),
                ).toBeVisible();
                await page.keyboard.press('Escape');
                await expect(
                    tools.getByRole('button', { name: 'Trends', exact: true }),
                ).toBeFocused();
            }
            const toolButtons = page
                .getByRole('navigation', { name: 'Reflection tools' })
                .getByRole('button');
            await expect(toolButtons).toHaveCount(4);
            expect(
                await toolButtons.evaluateAll((nodes) =>
                    nodes.every((node) => {
                        const styles = getComputedStyle(node);
                        return (
                            parseFloat(styles.borderTopWidth) > 0 &&
                            styles.backgroundColor !== 'rgba(0, 0, 0, 0)'
                        );
                    }),
                ),
            ).toBe(true);
            for (const row of geometry.rows) {
                expect(row.top).toBeGreaterThanOrEqual(geometry.top);
                expect(row.bottom).toBeLessThanOrEqual(geometry.bottom);
                expect(row.left).toBeGreaterThanOrEqual(0);
                expect(row.right).toBeLessThanOrEqual(geometry.width);
            }
            for (const label of [
                'Answers',
                'Trends',
                'Compare',
                'Export',
                'About this result',
                'Log in to save',
            ]) {
                if (viewport.width < 640)
                    await page
                        .getByRole('button', { name: label, exact: true })
                        .scrollIntoViewIfNeeded();
                await expect(
                    page.getByRole('button', { name: label, exact: true }),
                ).toBeInViewport({ ratio: 1 });
            }
            await expect(
                page.getByRole('link', { name: 'Review answers' }),
            ).toBeInViewport({ ratio: 1 });
            await page.evaluate(() => document.fonts.ready);
            await page.screenshot({
                path: testInfo.outputPath('clearing.png'),
            });
            await page
                .getByRole('button', { name: 'About this result' })
                .click();
            await expect(
                page.getByRole('dialog').getByRole('heading', {
                    name: 'Everyday context',
                    exact: true,
                }),
            ).toBeVisible();
            await page.keyboard.press('Escape');
            await expect(
                page.getByRole('button', {
                    name: 'About this result',
                }),
            ).toBeFocused();
            await page
                .getByRole('button', { name: 'Export', exact: true })
                .click();
            await page.getByLabel('Answers and check-in note').uncheck();
            await selectOption(page, page.getByLabel('File format'), {
                label: 'JSON',
            });
            const downloadReady = page.waitForEvent('download');
            await page.getByRole('button', { name: 'Download export' }).click();
            const download = await downloadReady;
            const exported = JSON.parse(
                await readFile((await download.path())!, 'utf8'),
            );
            expect(exported).not.toHaveProperty('answers');
            expect(exported.result.contextCode).toBe(
                preview.reflection.result.contextCode,
            );
            expect(JSON.stringify(exported)).not.toMatch(
                /dateOfBirth|referenceSex|ageAtMeasurement|AI description/,
            );
            await page.keyboard.press('Escape');
            await expect(
                page
                    .locator('[data-reflection-date]')
                    .filter({ hasText: '(Unsaved)' }),
            ).toBeVisible();
            if (viewport.width < 1024) {
                await page
                    .getByRole('button', {
                        name: 'Saved check-ins',
                        exact: true,
                    })
                    .click();
                await expect(
                    page.getByRole('dialog').getByRole('link', {
                        name: 'Log in to continue',
                        exact: true,
                    }),
                ).toBeVisible();
                await page.keyboard.press('Escape');
                await expect(
                    page.getByRole('button', {
                        name: 'Saved check-ins',
                        exact: true,
                    }),
                ).toBeFocused();
            }
            if (viewport.width < 640) {
                const collapse = page.getByRole('button', {
                    name: 'Collapse result panel',
                    exact: true,
                });
                const box = (await collapse.boundingBox())!;
                await page.mouse.move(
                    box.x + box.width / 2,
                    box.y + box.height / 2,
                );
                await page.mouse.down();
                await page.mouse.move(
                    box.x + box.width / 2,
                    box.y + box.height + 70,
                    { steps: 6 },
                );
                await page.mouse.up();
                const handle = page.getByRole('button', {
                    name: 'Expand result panel',
                    exact: true,
                });
                await expect(handle).toBeFocused();
                await expect(
                    page.getByRole('region', {
                        name: 'Overview statistics',
                        exact: true,
                    }),
                ).not.toBeVisible();
                await page.keyboard.press('ArrowUp');
                await expect(
                    page.getByRole('region', {
                        name: 'Overview statistics',
                        exact: true,
                    }),
                ).toBeVisible();
                await page.keyboard.press('ArrowDown');
                await expect(handle).toHaveAttribute('aria-expanded', 'false');
                await page.keyboard.press('ArrowUp');
                await page.keyboard.press('Escape');
                await expect(handle).toBeFocused();
                await expect(
                    page.locator('[data-clearing-scene] :is(img, canvas)'),
                ).toBeInViewport({ ratio: 1 });
            }
        });
    });
}

test.describe('signed-in mobile dashboard regressions', () => {
    test('320x568 header stays clear and drawer AI card does not overlap tools', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await previewLogin(page, 'returning');
        await page.goto('/dashboard');
        await expect(page.locator('[data-reflection-heading]')).toBeVisible();

        const headerGap = await page.evaluate(() => {
            const brand = document
                .querySelector('header a[aria-label="Miru homepage"]')!
                .getBoundingClientRect();
            const history = document
                .querySelector('header button[aria-label="Saved check-ins"]')!
                .getBoundingClientRect();
            return {
                brandRight: brand.right,
                historyLeft: history.left,
                overflow:
                    document.documentElement.scrollWidth - window.innerWidth,
            };
        });
        expect(headerGap.overflow).toBeLessThanOrEqual(0);
        expect(headerGap.brandRight).toBeLessThanOrEqual(headerGap.historyLeft);

        await page
            .getByRole('button', { name: 'Expand result panel', exact: true })
            .click();
        await expect(page.locator('[data-ai-suggestions]')).toBeAttached();
        await page.locator('[data-ai-chat-pill]').scrollIntoViewIfNeeded();
        const layout = await page.evaluate(() => {
            const ai = document
                .querySelector('[aria-label="AI features"]')!
                .getBoundingClientRect();
            const tools = document
                .querySelector(
                    '[data-result-panel] [aria-label="Reflection tools"]',
                )!
                .getBoundingClientRect();
            return { aiBottom: ai.bottom, toolsTop: tools.top };
        });
        expect(layout.aiBottom).toBeLessThanOrEqual(layout.toolsTop + 1);
        await page.locator('[data-ai-chat-pill]').click();
        await expect(page.getByLabel('Message the AI')).toBeVisible();
    });

    test('375x667 mobile chat input stays clear of Reflection tools', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 375, height: 667 });
        await previewLogin(page, 'returning');
        await page.goto('/dashboard');
        await page
            .getByRole('button', { name: 'Expand result panel', exact: true })
            .click();
        await page.locator('[data-ai-chat-pill]').click();
        await expect(page.getByLabel('Message the AI')).toBeVisible();
        const bounds = await page.evaluate(() => {
            const input = document
                .querySelector('[aria-label="Message the AI"]')!
                .getBoundingClientRect();
            const send = document
                .querySelector('[aria-label="Send message"]')!
                .getBoundingClientRect();
            const tools = document
                .querySelector(
                    '[data-result-panel] [aria-label="Reflection tools"]',
                )!
                .getBoundingClientRect();
            return {
                inputBottom: input.bottom,
                sendBottom: send.bottom,
                toolsTop: tools.top,
            };
        });
        expect(bounds.inputBottom).toBeLessThanOrEqual(bounds.toolsTop + 1);
        expect(bounds.sendBottom).toBeLessThanOrEqual(bounds.toolsTop + 1);
    });

    test('667x375 account menu scrolls within the viewport so sign-out stays reachable', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 667, height: 375 });
        await previewLogin(page, 'returning');
        await page.goto('/dashboard');
        await page.locator('[data-account-menu-trigger]').click();
        const menu = page.getByRole('navigation', {
            name: 'Account navigation',
        });
        await expect(menu).toBeVisible();
        const menuBounds = await menu.evaluate((el) => {
            const rect = el.getBoundingClientRect();
            return { bottom: rect.bottom, viewportHeight: window.innerHeight };
        });
        expect(menuBounds.bottom).toBeLessThanOrEqual(
            menuBounds.viewportHeight + 1,
        );
        const signOut = menu.getByRole('button', { name: /Sign out/i });
        await signOut.scrollIntoViewIfNeeded();
        await expect(signOut).toBeInViewport({ ratio: 1 });
    });

    test('floating welcome-back notice keeps Mimu position stable and stays dismissed across reload', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await previewLogin(page, 'returning');
        const history = (
            await (
                await page.request.get('/api/v1/reflections?limit=50')
            ).json()
        ).items;
        const olderOnly = history.slice(4);
        await page.route('**/api/v1/reflections?*', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ items: olderOnly, nextCursor: null }),
            });
        });

        await page.goto('/dashboard');
        const slot = page.locator('[data-clearing-notice]');
        await expect(slot).toHaveAttribute('aria-live', 'polite');
        const welcome = slot.locator('[data-welcome-back]');
        await expect(welcome).toBeVisible();
        const noticeBox = (await welcome.boundingBox())!;
        expect(noticeBox.width).toBeLessThanOrEqual(340.5);

        const portrait = page.locator('[data-clearing-scene] :is(img, canvas)');
        await expect(portrait).toBeVisible();
        const withNoticeBox = (await portrait.boundingBox())!;

        await welcome
            .getByRole('button', { name: 'Dismiss', exact: true })
            .click();
        await expect(welcome).toHaveCount(0);

        const withoutNoticeBox = (await portrait.boundingBox())!;
        expect(
            Math.abs(withNoticeBox.x - withoutNoticeBox.x),
        ).toBeLessThanOrEqual(0.5);
        expect(
            Math.abs(withNoticeBox.y - withoutNoticeBox.y),
        ).toBeLessThanOrEqual(0.5);
        expect(
            Math.abs(withNoticeBox.width - withoutNoticeBox.width),
        ).toBeLessThanOrEqual(0.5);
        expect(
            Math.abs(withNoticeBox.height - withoutNoticeBox.height),
        ).toBeLessThanOrEqual(0.5);

        await page.reload();
        await expect(portrait).toBeVisible();
        await expect(page.locator('[data-welcome-back]')).toHaveCount(0);
    });
});
