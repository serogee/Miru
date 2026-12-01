import { expect, test } from '@playwright/test';
import { manualQuestions, previewLogin } from './setup';

test.describe('mobile responsiveness regressions', () => {
    for (const viewport of [
        { width: 320, height: 568 },
        { width: 360, height: 780 },
    ]) {
        test(`signed-in homepage header fits ${viewport.width}x${viewport.height} without overlap or wrap`, async ({
            page,
        }) => {
            await page.setViewportSize(viewport);
            await previewLogin(page, 'returning');
            await page.goto('/dashboard');
            await expect(
                page.locator('[data-reflection-heading]'),
            ).toBeVisible();
            await page.goto('/');
            await expect(
                page.locator('.site-header [data-account-menu-trigger]'),
            ).toBeHidden();

            const metrics = await page.evaluate(() => {
                const header = document.querySelector('header.site-header')!;
                const wordmark = document
                    .querySelector('.site-header .wordmark')!
                    .getBoundingClientRect();
                const checkin = document
                    .querySelector('.site-header .checkin-trigger')!
                    .getBoundingClientRect();
                const toggle = document
                    .querySelector('.site-header .menu-toggle')!
                    .getBoundingClientRect();
                return {
                    viewportWidth: window.innerWidth,
                    docOverflow:
                        document.documentElement.scrollWidth -
                        window.innerWidth,
                    headerOverflow: header.scrollWidth - header.clientWidth,
                    wordmarkRight: wordmark.right,
                    checkinLeft: checkin.left,
                    checkinHeight: checkin.height,
                    toggleRight: toggle.right,
                };
            });

            expect(metrics.docOverflow).toBeLessThanOrEqual(0);
            expect(metrics.headerOverflow).toBeLessThanOrEqual(1);
            expect(metrics.wordmarkRight).toBeLessThanOrEqual(
                metrics.checkinLeft,
            );
            expect(metrics.checkinHeight).toBeLessThanOrEqual(48);
            expect(metrics.toggleRight).toBeLessThanOrEqual(
                metrics.viewportWidth + 1,
            );

            await page.getByRole('button', { name: 'Open navigation' }).click();
            const mobileAccount = page.locator(
                '#mobile-menu [data-mobile-account-menu]',
            );
            await expect(mobileAccount).toBeVisible();
            await expect(
                mobileAccount.getByRole('link', { name: 'Saved check-ins' }),
            ).toBeVisible();
            await expect(
                mobileAccount.getByRole('link', { name: 'Account settings' }),
            ).toBeVisible();
            await expect(
                mobileAccount.getByRole('button', {
                    name: /Sign out/i,
                }),
            ).toBeVisible();
        });
    }

    for (const viewport of [
        { width: 320, height: 568 },
        { width: 360, height: 780 },
    ]) {
        test(`mobile check-in shows one top date button and single-line counter at ${viewport.width}x${viewport.height}`, async ({
            page,
        }) => {
            await page.setViewportSize(viewport);
            await manualQuestions(page);
            await page.goto('/checkin');
            await expect(page.getByRole('radio')).toHaveCount(5);

            const visibleWeekButtons = await page
                .getByRole('button', { name: /Change check-in week/i })
                .evaluateAll(
                    (buttons) =>
                        buttons.filter((button) => {
                            const rect = button.getBoundingClientRect();
                            return rect.width > 0 && rect.height > 0;
                        }).length,
                );
            expect(visibleWeekButtons).toBe(1);

            const row = await page.evaluate(() => {
                const select = document
                    .querySelector('[aria-label="Question category"]')!
                    .getBoundingClientRect();
                const counter = [...document.querySelectorAll('span')]
                    .find(
                        (el) => el.textContent?.trim() === 'Question 1 of 28',
                    )!
                    .getBoundingClientRect();
                return {
                    selectRight: select.right,
                    counterLeft: counter.left,
                    counterHeight: counter.height,
                };
            });
            expect(row.selectRight).toBeLessThanOrEqual(row.counterLeft);
            expect(row.counterHeight).toBeLessThanOrEqual(24);
        });
    }

    test('667x375 check-in landscape keeps heading, pills, and note bar free of collisions', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 667, height: 375 });
        await manualQuestions(page);
        await page.goto('/checkin');
        await expect(page.getByRole('radio')).toHaveCount(5);

        const visibleWeekButtons = await page
            .getByRole('button', { name: /Change check-in week/i })
            .evaluateAll(
                (buttons) =>
                    buttons.filter((button) => {
                        const rect = button.getBoundingClientRect();
                        return rect.width > 0 && rect.height > 0;
                    }).length,
            );
        expect(visibleWeekButtons).toBe(1);

        const selectPadding = await page
            .getByRole('combobox', { name: 'Question category' })
            .evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft));
        expect(selectPadding).toBeGreaterThanOrEqual(8);

        for (const index of [22, 27]) {
            await page.locator('[data-question-progress]').nth(index).click();
            await expect(
                page.getByText(`Question ${index + 1} of 28`, { exact: true }),
            ).toBeVisible();
            const layout = await page.evaluate(() => {
                const progress = document
                    .querySelector('[aria-label="Jump to question"]')!
                    .getBoundingClientRect();
                const heading = document
                    .querySelector('#checkin-question')!
                    .getBoundingClientRect();
                const help = [...document.querySelectorAll('button')]
                    .find((b) =>
                        b.textContent?.includes('About this question'),
                    )!
                    .getBoundingClientRect();
                const note = [...document.querySelectorAll('button')]
                    .find((b) => b.textContent?.includes('Add a weekly note'))
                    ?.getBoundingClientRect();
                const footer = document
                    .querySelector('footer')!
                    .getBoundingClientRect();
                return {
                    progressBottom: progress.bottom,
                    headingTop: heading.top,
                    helpBottom: help.bottom,
                    noteTop: note?.top ?? null,
                    noteBottom: note?.bottom ?? null,
                    footerTop: footer.top,
                    footerBottom: footer.bottom,
                    viewportHeight: window.innerHeight,
                };
            });
            expect(layout.headingTop).toBeGreaterThanOrEqual(
                layout.progressBottom - 1,
            );
            expect(layout.footerBottom).toBeLessThanOrEqual(
                layout.viewportHeight + 1,
            );
            if (layout.noteTop !== null && layout.noteBottom !== null) {
                expect(layout.helpBottom).toBeLessThanOrEqual(
                    layout.noteTop + 1,
                );
                expect(layout.noteBottom).toBeLessThanOrEqual(
                    layout.footerTop + 1,
                );
            }
        }
    });

    for (const viewport of [
        { width: 320, height: 568 },
        { width: 667, height: 375 },
    ]) {
        test(`welcome onboarding Step 6 heading stays reachable at ${viewport.width}x${viewport.height}`, async ({
            page,
        }) => {
            await page.setViewportSize(viewport);
            await page.request.get('/api/v1/account');
            await page.request.post('/api/v1/auth/preview', {
                data: { mode: 'first' },
            });
            await page.goto('/welcome');
            await page.getByRole('button', { name: /Step 6:/i }).click();
            await expect(
                page.getByRole('heading', {
                    name: 'Ready to enter your clearing?',
                }),
            ).toBeVisible();

            const bounds = await page.evaluate(() => {
                const form = document.querySelector('#welcome-step-form')!;
                const scroller = form.parentElement!;
                const heading = form
                    .querySelector('h1')!
                    .getBoundingClientRect();
                const container = scroller.getBoundingClientRect();
                return {
                    scrollTop: scroller.scrollTop,
                    headingTop: heading.top,
                    containerTop: container.top,
                };
            });
            expect(bounds.scrollTop).toBe(0);
            expect(bounds.headingTop).toBeGreaterThanOrEqual(
                bounds.containerTop - 1,
            );
        });
    }

    for (const width of [320, 360]) {
        test(`settings navigation tabs stay single-line and equal height at ${width}px`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height: 700 });
            await previewLogin(page, 'returning');
            await page.goto('/settings');
            const nav = page.getByRole('navigation', {
                name: 'Settings pages',
            });
            await expect(nav).toBeVisible();
            const metrics = await nav.evaluate((el) => {
                const tabs = [...el.querySelectorAll('div > a')].map((a) =>
                    a.getBoundingClientRect(),
                );
                return {
                    overflow:
                        document.documentElement.scrollWidth -
                        window.innerWidth,
                    heights: tabs.map((t) => Math.round(t.height)),
                };
            });
            expect(metrics.overflow).toBeLessThanOrEqual(0);
            expect(metrics.heights).toHaveLength(2);
            expect(
                Math.abs(metrics.heights[0]! - metrics.heights[1]!),
            ).toBeLessThanOrEqual(1);
            expect(metrics.heights[0]!).toBeLessThanOrEqual(48);
        });
    }
});
