import { expect, test, type Page } from '@playwright/test';
import { acknowledgeProfile } from './setup';

test.beforeEach(async ({ page }) => acknowledgeProfile(page));

async function expectQuestionToFit(page: Page) {
    const geometry = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>(
            '[data-question-panel]',
        )!;
        const panelBounds = panel.getBoundingClientRect();
        const options = [
            ...panel.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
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
    expect(geometry.options).toHaveLength(6);
    const frequency = geometry.options.slice(0, 5);
    for (const [index, option] of frequency.entries()) {
        expect(Math.abs(option.y - frequency[0].y)).toBeLessThan(1);
        expect(option.width).toBeGreaterThanOrEqual(44);
        expect(option.height).toBeGreaterThanOrEqual(44);
        if (index) expect(option.x).toBeGreaterThan(frequency[index - 1].right);
    }
    expect(geometry.options[5].y).toBeGreaterThanOrEqual(frequency[0].bottom);
    expect(geometry.promptTop).toBeGreaterThanOrEqual(geometry.panel.top);
    expect(geometry.options[5].bottom).toBeLessThanOrEqual(
        geometry.panel.bottom,
    );
    expect(geometry.options[5].bottom).toBeLessThanOrEqual(geometry.footerTop);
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
]) {
    test.describe(`questionnaire ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport });
        test('choices stay in one row and only the sidebar can scroll', async ({
            page,
        }, testInfo) => {
            await page.goto('/checkin');
            await expect(page.getByRole('radio')).toHaveCount(6);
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
                await page
                    .getByRole('combobox', { name: 'Question category' })
                    .selectOption({ label: 'Food & drinks' });
            }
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
            if ((await sidebar.isVisible()) && viewport.height <= 600) {
                await sidebar.evaluate((node) => {
                    node.scrollTop = node.scrollHeight;
                });
                expect(
                    await sidebar.evaluate((node) => node.scrollTop),
                ).toBeGreaterThan(0);
                await expectQuestionToFit(page);
            }
            await page.mouse.move(viewport.width - 50, viewport.height / 2);
            await page.mouse.wheel(0, 700);
            await page.evaluate(() => new Promise(requestAnimationFrame));
            await expectQuestionToFit(page);
            await page.screenshot({
                path: testInfo.outputPath('questionnaire.png'),
            });
        });
    });
}
