import { manualQuestions } from './setup';
import { selectOption } from './setup';
import { expect, test, type Page } from '@playwright/test';

async function expectQuestionToFit(page: Page) {
    const geometry = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>(
            '[data-question-panel]',
        )!;
        const panelBounds = panel.getBoundingClientRect();
        const options = [
            ...document.querySelectorAll<HTMLInputElement>(
                'input[type="radio"]',
            ),
        ].map((input) => {
            const bounds = input.closest('label')!.getBoundingClientRect();
            return {
                x: bounds.x,
                y: bounds.y,
                right: bounds.right,
                bottom: bounds.bottom,
                width: bounds.width,
                height: bounds.height,
            };
        });
        const prompt = panel.querySelector('h1')!.getBoundingClientRect();
        const footer = document
            .querySelector('footer')!
            .getBoundingClientRect();
        return {
            options,
            helpAndNotSure: [...panel.querySelectorAll('button')].map(
                (button) => {
                    const { x, top, right, height } =
                        button.getBoundingClientRect();
                    return { x, top, right, height };
                },
            ),
            helpTop:
                [...panel.querySelectorAll('button')]
                    .find((button) =>
                        button.textContent?.includes('About this question'),
                    )
                    ?.getBoundingClientRect().top ?? null,
            alignment: [...panel.querySelectorAll('label')]
                .filter((label) => label.querySelector('svg'))
                .map((label) => {
                    const svg = label
                        .querySelector('svg')!
                        .getBoundingClientRect();
                    const text = label
                        .querySelector('span')!
                        .getBoundingClientRect();
                    return {
                        svgCenter: svg.x + svg.width / 2,
                        textCenter: text.x + text.width / 2,
                        height: svg.height,
                        width: svg.width,
                    };
                }),
            panel: { top: panelBounds.top, bottom: panelBounds.bottom },
            promptTop: prompt.top,
            footerTop: footer.top,
            footerBottom: footer.bottom,
            viewportHeight: innerHeight,
            pageHeight: document.documentElement.scrollHeight,
            pageWidth: document.documentElement.scrollWidth,
            viewportWidth: innerWidth,
            questionHeight: panel.scrollHeight,
            questionClientHeight: panel.clientHeight,
            questionOverflow: getComputedStyle(panel).overflowY,
            scrollY,
        };
    });
    expect(geometry.options).toHaveLength(5);
    const frequency = geometry.options.slice(0, 5);
    for (const [index, option] of frequency.entries()) {
        expect(Math.abs(option.y - frequency[0].y)).toBeLessThan(1);
        expect(option.width).toBeGreaterThanOrEqual(44);
        expect(option.height).toBeGreaterThanOrEqual(44);
        if (index) expect(option.x).toBeGreaterThan(frequency[index - 1].right);
    }
    expect(geometry.promptTop).toBeGreaterThanOrEqual(geometry.panel.top);
    expect(frequency[0].bottom).toBeLessThanOrEqual(geometry.panel.bottom);
    const [help, notSure] = geometry.helpAndNotSure;
    if (help && notSure) {
        expect(notSure.x).toBeGreaterThan(help.right);
        expect(notSure.top).toBe(help.top);
        expect(notSure.height).toBeGreaterThanOrEqual(44);
    }
    if (geometry.helpTop !== null) {
        expect(geometry.helpTop).toBeGreaterThanOrEqual(frequency[0].bottom);
    }
    for (const alignment of geometry.alignment) {
        expect(
            Math.abs(alignment.svgCenter - alignment.textCenter),
        ).toBeLessThan(1);
        expect(alignment.height / alignment.width).toBeLessThan(0.65);
    }
    expect(geometry.footerBottom).toBeLessThanOrEqual(
        geometry.viewportHeight + 1,
    );
    expect(geometry.pageHeight).toBeLessThanOrEqual(
        geometry.viewportHeight + 1,
    );
    expect(geometry.pageWidth).toBeLessThanOrEqual(geometry.viewportWidth);
    expect(geometry.questionHeight).toBeLessThanOrEqual(
        geometry.questionClientHeight + 1,
    );
    expect(['auto', 'scroll']).not.toContain(geometry.questionOverflow);
    expect(geometry.scrollY).toBe(0);
}

for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1280, height: 600 },
    { width: 960, height: 430 },
    { width: 768, height: 1024 },
    { width: 844, height: 390 },
    { width: 320, height: 568 },
    { width: 390, height: 844 },
]) {
    test.describe(`questionnaire ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport });
        test('choices stay in one row and only the sidebar can scroll', async ({
            page,
        }, testInfo) => {
            test.slow();
            await page.goto('/checkin');
            await expect(page.getByRole('radio')).toHaveCount(5);
            for (const [index, range] of [
                '0 days',
                '1-2 days',
                '3-4 days',
                '5-6 days',
                '7 days',
            ].entries()) {
                await expect(
                    page.getByText(range, { exact: true }),
                ).toBeVisible();
                await expect(
                    page.getByRole('radio').nth(index),
                ).toHaveAccessibleDescription(range);
            }
            await expectQuestionToFit(page);
            const groups = await page
                .locator('[data-progress-group]')
                .evaluateAll((elements) =>
                    elements.map((group) => ({
                        count: group.children.length,
                        colors: [...group.children].map(
                            (bar) => getComputedStyle(bar).backgroundColor,
                        ),
                    })),
                );
            expect(groups).toHaveLength(7);
            expect(new Set(groups.map((group) => group.colors[0])).size).toBe(
                7,
            );
            for (const group of groups) {
                expect(group.count).toBe(4);
                expect(new Set(group.colors).size).toBe(1);
            }
            const categoryNavigation = page.getByRole('navigation', {
                name: 'Check-in categories',
            });
            if (await categoryNavigation.isVisible()) {
                await categoryNavigation
                    .getByRole('button', { name: /Food & drinks/ })
                    .click();
            } else {
                await selectOption(
                    page,
                    page.getByRole('combobox', { name: 'Question category' }),
                    { label: 'Food & drinks' },
                );
            }
            await expect(
                page.getByText('Question 21 of 28', { exact: true }),
            ).toBeVisible();
            for (let i = 0; i < 2; i++) {
                const prompt = await page
                    .getByRole('heading', { level: 1 })
                    .innerText();
                await page.getByRole('radio').nth(2).check();
                await page
                    .getByRole('button', { name: 'Next', exact: true })
                    .click();
                await expect(
                    page.getByRole('heading', { level: 1 }),
                ).not.toHaveText(prompt);
            }
            await expect(page.getByRole('heading', { level: 1 })).toHaveText(
                'How often did your routine make it difficult to eat regularly?',
            );
            await expectQuestionToFit(page);
            const sidebar = page.getByRole('complementary');
            if (await sidebar.isVisible()) {
                const date = sidebar
                    .getByRole('button', {
                        name: /Change check-in week/,
                    })
                    .locator('span');
                expect(
                    await date.evaluate((node) => ({
                        wrap: getComputedStyle(node).whiteSpace,
                        fits: node.scrollWidth <= node.clientWidth,
                    })),
                ).toEqual({ wrap: 'nowrap', fits: true });
                if (
                    await sidebar.evaluate(
                        (node) => node.scrollHeight > node.clientHeight,
                    )
                ) {
                    await sidebar.evaluate((node) => {
                        node.scrollTop = node.scrollHeight;
                    });
                    expect(
                        await sidebar.evaluate((node) => node.scrollTop),
                    ).toBeGreaterThan(0);
                    await expectQuestionToFit(page);
                }
            }
            await page.mouse.move(viewport.width - 50, viewport.height / 2);
            await page.mouse.wheel(0, 700);
            await page.evaluate(() => new Promise(requestAnimationFrame));
            await expectQuestionToFit(page);
            await page.screenshot({
                path: testInfo.outputPath('questionnaire.png'),
            });
            if (await categoryNavigation.isVisible())
                await categoryNavigation
                    .getByRole('button', { name: /Rest/ })
                    .click();
            else
                await selectOption(
                    page,
                    page.getByRole('combobox', { name: 'Question category' }),
                    { label: 'Rest' },
                );
            await expect(
                page.getByText('Question 1 of 28', { exact: true }),
            ).toBeVisible();
            for (let number = 1; number <= 28; number++) {
                await expectQuestionToFit(page);
                await expect(
                    page.getByRole('radio', { name: 'Rarely', exact: true }),
                ).toHaveAccessibleDescription(
                    [1, 5, 9, 13, 28].includes(number) ? '1-2 days' : '',
                );
                if (number === 28) break;
                await page.getByRole('radio').nth(2).check();
                await page
                    .getByRole('button', { name: 'Next', exact: true })
                    .click();
                await expect(
                    page.getByText(`Question ${number + 1} of 28`, {
                        exact: true,
                    }),
                ).toBeVisible();
            }
            const note = page.getByRole('button', {
                name: 'Add a weekly note',
            });
            const skipped = page.getByText(
                'Skipped questions will be recorded as Not sure when you finish.',
            );
            await expect(note).toBeVisible();
            await expect(skipped).toBeVisible();
            const noteBounds = (await note.boundingBox())!;
            const skippedBounds = (await skipped.boundingBox())!;
            const footerBounds = (await page.locator('footer').boundingBox())!;
            expect(noteBounds.x + noteBounds.width).toBeLessThan(
                skippedBounds.x,
            );
            expect(noteBounds.y).toBeLessThan(
                skippedBounds.y + skippedBounds.height,
            );
            expect(noteBounds.y + noteBounds.height).toBeLessThanOrEqual(
                footerBounds.y,
            );
            expect(skippedBounds.y + skippedBounds.height).toBeLessThanOrEqual(
                footerBounds.y,
            );
            await page.getByRole('radio').nth(2).check();
            await expect(
                page.locator('label:has(input:checked) svg'),
            ).toHaveCount(1);
            await page.screenshot({
                path: testInfo.outputPath('questionnaire-last.png'),
            });
        });
    });
}

test.beforeEach(async ({ page }) => {
    await manualQuestions(page);
});
