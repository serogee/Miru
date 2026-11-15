import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const referenceURL = process.env.MIRU_REFERENCE_URL ?? 'http://127.0.0.1:4181';
const properties = [
    'display',
    'visibility',
    'position',
    'z-index',
    'overflow-x',
    'overflow-y',
    'color',
    'background-color',
    'background-image',
    'background-size',
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'line-height',
    'letter-spacing',
    'text-align',
    'text-decoration-line',
    'text-shadow',
    'white-space',
    'opacity',
    'filter',
    'transform',
    'transform-origin',
    'mask-image',
    'clip-path',
    'object-fit',
    'object-position',
    'image-rendering',
    'padding-top',
    'padding-right',
    'padding-bottom',
    'padding-left',
    'margin-top',
    'margin-right',
    'margin-bottom',
    'margin-left',
    'border-top-width',
    'border-right-width',
    'border-bottom-width',
    'border-left-width',
    'border-top-color',
    'border-right-color',
    'border-bottom-color',
    'border-left-color',
    'border-top-style',
    'border-right-style',
    'border-bottom-style',
    'border-left-style',
    'border-top-left-radius',
    'border-top-right-radius',
    'border-bottom-left-radius',
    'border-bottom-right-radius',
    'box-shadow',
    'outline-color',
    'outline-style',
    'outline-width',
    'outline-offset',
    'gap',
    'grid-template-columns',
    'grid-template-rows',
    'align-items',
    'justify-content',
    'flex-direction',
    'flex-wrap',
    'flex-shrink',
    'transition-property',
    'transition-duration',
    'transition-timing-function',
    'animation-name',
    'animation-duration',
    'content',
    'pointer-events',
];

async function settle(page: Page, decodeAll: boolean) {
    await expect(page.locator('.hero')).not.toHaveClass(/scene-initializing/);
    await page.evaluate(async (decodeAll) => {
        const images = decodeAll
            ? [...document.images]
            : [
                  ...document.querySelectorAll<HTMLImageElement>(
                      '.hero-world img',
                  ),
              ];
        if (decodeAll) for (const image of images) image.loading = 'eager';
        await Promise.allSettled(images.map((image) => image.decode()));
        await document.fonts.ready;
        document.documentElement.style.scrollBehavior = 'auto';
        await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
    }, decodeAll);
    // Let the reference's 200ms interaction transitions reach the same end state.
    await page.waitForTimeout(250);
    // Prime offscreen layout before Chromium resolves automatic margins.
    if (decodeAll)
        await page.screenshot({ fullPage: true, animations: 'disabled' });
}

async function measurements(page: Page) {
    return page.locator('#app *').evaluateAll(
        (elements, names) =>
            elements.map((element) => {
                const bounds = element.getBoundingClientRect();
                const read = (pseudo?: string) => {
                    const style = getComputedStyle(element, pseudo);
                    if (pseudo && ['none', 'normal'].includes(style.content))
                        return names.map((name) =>
                            name === 'content' ? style.content : '',
                        );
                    return names.map((name) => style.getPropertyValue(name));
                };
                return {
                    tag: element.tagName,
                    id: element.id,
                    textRuns: [...element.childNodes]
                        .filter((node) => node.nodeType === Node.TEXT_NODE)
                        .map((node) => node.textContent),
                    bounds: [bounds.x, bounds.y, bounds.width, bounds.height],
                    style: read(),
                    before: read('::before'),
                    after: read('::after'),
                };
            }),
        properties,
    );
}

async function compare(
    reference: Page,
    candidate: Page,
    info: TestInfo,
    name: string,
    pixels: boolean | string = true,
) {
    await Promise.all([
        settle(reference, name === 'initial'),
        settle(candidate, name === 'initial'),
    ]);
    const [expected, actual] = await Promise.all([
        measurements(reference),
        measurements(candidate),
    ]);
    expect(actual.length, `${name}: DOM element count`).toBe(expected.length);
    const differences: string[] = [];
    actual.forEach((element, index) => {
        const baseline = expected[index];
        const label = `${index}:${element.tag}#${element.id}`;
        if (element.tag !== baseline.tag || element.id !== baseline.id)
            differences.push(`${label}: DOM identity`);
        if (
            JSON.stringify(element.textRuns) !==
            JSON.stringify(baseline.textRuns)
        )
            differences.push(
                `${label}: text runs ${JSON.stringify(baseline.textRuns)} -> ${JSON.stringify(element.textRuns)}`,
            );
        element.bounds.forEach((value, axis) => {
            if (Math.abs(value - baseline.bounds[axis]) > 0.5)
                differences.push(
                    `${label}: bounds[${axis}] ${baseline.bounds[axis]} -> ${value}`,
                );
        });
        for (const state of ['style', 'before', 'after'] as const) {
            element[state].forEach((value, property) => {
                if (value !== baseline[state][property])
                    differences.push(
                        `${label}:${state}:${properties[property]} ${baseline[state][property]} -> ${value}`,
                    );
            });
        }
    });
    if (differences.length) {
        await info.attach(`${name}-geometry`, {
            body: JSON.stringify({ differences, expected, actual }, null, 2),
            contentType: 'application/json',
        });
    }
    expect(differences, `${name}: geometry and computed styles`).toEqual([]);
    if (pixels) {
        const size = reference.viewportSize()!;
        const filename = `${size.width}x${size.height}-${name}.png`;
        const path = info.snapshotPath(filename);
        await mkdir(dirname(path), { recursive: true });
        const capture = (target: Page) =>
            typeof pixels === 'string'
                ? target.locator(pixels).screenshot({ animations: 'disabled' })
                : target.screenshot({
                      fullPage: name === 'initial',
                      animations: 'disabled',
                  });
        const [baseline, actual] = await Promise.all([
            capture(reference),
            capture(candidate),
        ]);
        await writeFile(path, baseline);
        if (name === 'initial')
            await writeFile(info.outputPath(`candidate-${filename}`), actual);
        expect(actual).toMatchSnapshot(filename, {
            threshold: 0.01,
            maxDiffPixels: 0,
        });
    }
}

for (const [width, height] of [
    [1600, 1000],
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [425, 867],
    [390, 844],
    [320, 700],
    [425, 667],
    [425, 1024],
]) {
    test.describe(`visual ${width}x${height}`, () => {
        test.use({ viewport: { width, height } });
        test('matches the production reference at rest, scroll, and interaction states', async ({
            page,
            context,
        }, info) => {
            const reference = await context.newPage();
            try {
                await Promise.all([
                    reference.goto(referenceURL),
                    page.goto('/'),
                ]);
                await compare(reference, page, info, 'initial');
                for (const scroll of [240, 600]) {
                    await Promise.all(
                        [reference, page].map((target) =>
                            target.evaluate((y) => scrollTo(0, y), scroll),
                        ),
                    );
                    await compare(reference, page, info, `scroll-${scroll}`);
                }
                // Exercise stateful styling once per desktop/tablet/phone layout;
                // the complete size matrix above still checks rest and scroll.
                if (![1440, 768, 390].includes(width)) return;
                for (let index = 0; index < 4; index++) {
                    await Promise.all(
                        [reference, page].map((target) =>
                            target.locator('.slime-card').nth(index).focus(),
                        ),
                    );
                    await compare(
                        reference,
                        page,
                        info,
                        `card-focus-${index}`,
                        `.slime-card:nth-child(${index + 1})`,
                    );
                }
                await Promise.all(
                    [reference, page].map((target) =>
                        target.locator('.hero-actions .button').hover(),
                    ),
                );
                await compare(
                    reference,
                    page,
                    info,
                    'button-hover',
                    '.hero-actions .button',
                );
                await Promise.all(
                    [reference, page].map((target) =>
                        target.locator('.hero-actions .button').focus(),
                    ),
                );
                await compare(
                    reference,
                    page,
                    info,
                    'button-focus',
                    '.hero-actions .button',
                );
                if (width <= 760) {
                    await Promise.all(
                        [reference, page].map((target) =>
                            target
                                .getByRole('button', {
                                    name: 'Open navigation',
                                })
                                .click(),
                        ),
                    );
                    await compare(reference, page, info, 'menu-open');
                } else {
                    await Promise.all(
                        [reference, page].map((target) =>
                            target.locator('.desktop-nav a').first().hover(),
                        ),
                    );
                    await compare(
                        reference,
                        page,
                        info,
                        'nav-hover',
                        '.desktop-nav',
                    );
                }
                await Promise.all(
                    [reference, page].map((target) =>
                        target.emulateMedia({ reducedMotion: 'reduce' }),
                    ),
                );
                await Promise.all(
                    [reference, page].map((target) =>
                        target.locator('.slime-card').first().focus(),
                    ),
                );
                await compare(
                    reference,
                    page,
                    info,
                    'reduced-card-focus',
                    '.slime-card:first-child',
                );
            } finally {
                await reference.close();
            }
        });
    });
}

test('matches all breakpoint boundaries and short desktop heights', async ({
    browser,
}, info) => {
    test.setTimeout(360_000);
    const sizes = [350, 360, 480, 520, 760, 761, 1100, 1600]
        .flatMap((width) => [width - 1, width, width + 1])
        .filter((width, index, values) => values.indexOf(width) === index)
        .map((width) => [width, 900]);
    sizes.push(...[819, 820, 821].map((height) => [1280, height]));
    for (const [width, height] of sizes) {
        const context = await browser.newContext({
            viewport: { width, height },
        });
        try {
            const reference = await context.newPage();
            const page = await context.newPage();
            await Promise.all([
                reference.goto(referenceURL),
                page.goto(info.project.use.baseURL!),
            ]);
            await compare(
                reference,
                page,
                info,
                `boundary-${width}x${height}`,
                false,
            );
        } finally {
            await context.close();
        }
    }
});

test('preserves original hover behavior with touch and reduced motion', async ({
    browser,
}, info) => {
    const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
    });
    try {
        const reference = await context.newPage();
        const page = await context.newPage();
        await Promise.all([
            reference.goto(referenceURL),
            page.goto(info.project.use.baseURL!),
        ]);
        for (const target of [reference, page]) {
            expect(
                await target.evaluate(
                    () => matchMedia('(hover: hover)').matches,
                ),
            ).toBe(false);
            await target.locator('.slime-card').first().hover();
            expect(
                await target
                    .locator('.slime-card')
                    .first()
                    .evaluate((card) => card.matches(':hover')),
            ).toBe(true);
        }
        await compare(
            reference,
            page,
            info,
            'touch-hover',
            '.slime-card:first-child',
        );
        await Promise.all(
            [reference, page].map((target) =>
                target.emulateMedia({ reducedMotion: 'reduce' }),
            ),
        );
        await compare(
            reference,
            page,
            info,
            'touch-reduced-hover',
            '.slime-card:first-child',
        );
    } finally {
        await context.close();
    }
});
