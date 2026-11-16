import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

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
            const camp = await page.evaluate(async () => {
                const background = document.querySelector<HTMLImageElement>(
                    '[data-camp-background]',
                )!;
                const portrait = document.querySelector<HTMLImageElement>(
                    '[data-clearing-scene] img',
                )!;
                await Promise.all([background.decode(), portrait.decode()]);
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
                context.drawImage(
                    background,
                    (character.left + character.width / 2 - imageLeft) / scale,
                    (character.bottom - 1 - imageTop) / scale,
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
                'About this result',
                'Log in to save',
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
                .getByRole('button', { name: 'About this result' })
                .click();
            await expect(
                page.getByRole('dialog').getByRole('heading', {
                    name: 'Weekly context',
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
                    page.getByRole('dialog').getByRole('link', {
                        name: 'Log in to continue',
                        exact: true,
                    }),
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
