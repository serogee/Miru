import { expect, test } from '@playwright/test';
import { acknowledgeProfile } from './setup';
import { readFile } from 'node:fs/promises';

test.beforeEach(async ({ page }) => acknowledgeProfile(page));

for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1280, height: 600 },
    { width: 960, height: 430 },
    { width: 768, height: 1024 },
    { width: 844, height: 390 },
    { width: 320, height: 568 },
]) {
    test.describe(`${viewport.width}x${viewport.height} clearing`, () => {
        test.use({ viewport });
        test('seven statistics and reflection controls fit the fixed main panel', async ({
            page,
        }, testInfo) => {
            const session = await (
                await page.request.post('/api/v1/checkins', { data: {} })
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
                'How this result was chosen',
                'Log in to save this check-in',
            ])
                await expect(
                    page.getByRole('button', { name: label, exact: true }),
                ).toBeInViewport({ ratio: 1 });
            await expect(
                page.getByRole('link', { name: 'Review answers' }),
            ).toBeInViewport({ ratio: 1 });
            await page.evaluate(() => document.fonts.ready);
            await page.screenshot({
                path: testInfo.outputPath('clearing.png'),
            });
            await page
                .getByRole('button', { name: 'How this result was chosen' })
                .click();
            await expect(
                page
                    .getByRole('dialog')
                    .getByText('Context pairs', { exact: true }),
            ).toBeVisible();
            await page.keyboard.press('Escape');
            await expect(
                page.getByRole('button', {
                    name: 'How this result was chosen',
                }),
            ).toBeFocused();
            await page
                .getByRole('button', { name: 'Export', exact: true })
                .click();
            await page.getByLabel('Answers and weekly note').uncheck();
            await page.getByLabel('File format').selectOption('json');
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
                page.getByText('Unsaved result', { exact: true }),
            ).toBeVisible();
            if (viewport.width < 1024) {
                await page
                    .getByRole('button', { name: 'Past weeks', exact: true })
                    .click();
                await expect(
                    page
                        .getByRole('dialog')
                        .getByRole('button', { name: 'Examples', exact: true }),
                ).toBeVisible();
                await page.keyboard.press('Escape');
                await expect(
                    page.getByRole('button', {
                        name: 'Past weeks',
                        exact: true,
                    }),
                ).toBeFocused();
            }
        });
    });
}
