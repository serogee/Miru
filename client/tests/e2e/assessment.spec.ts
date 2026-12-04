import {
    acknowledgeProfile,
    manualQuestions,
    openAgeGatedCheckin,
    previewLogin,
    selectOption,
} from './setup';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function chooseWeek(page: Page) {
    for (let i = 0; i < 28; i++) {
        await expect(
            page.getByText(`Question ${i + 1} of 28`, { exact: true }),
        ).toBeVisible();
        await page.getByRole('radio').nth(2).check();
        await page
            .getByRole('button', {
                name: i === 27 ? 'Finish' : 'Next',
                exact: true,
            })
            .click();
    }
    await expect(page).toHaveURL(/\/dashboard\?session=.*preview=/);
    await expect(
        page.locator('[data-reflection-date]').filter({ hasText: '(Unsaved)' }),
    ).toBeVisible();
}
test('guest draft, refresh, calculation, demo sign-in, save, export and retake retain their context', async ({
    page,
}) => {
    test.slow();
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await openAgeGatedCheckin(page);
    await page.getByRole('radio').nth(2).check();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Previous', exact: true }).click();
    await expect(page.getByRole('radio').nth(2)).toBeChecked();
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await page.getByRole('button', { name: 'Clear draft answers' }).click();
    await expect(
        page.getByRole('button', { name: 'Next', exact: true }),
    ).toBeEnabled();
    await chooseWeek(page);
    const guestUrl = page.url();
    const result = await (
        await page.request.get(
            guestUrl
                .replace(/^.*\/dashboard\?/, '/api/v1/checkins/')
                .replace(/session=([^&]+)&preview=(.+)/, '$1/previews/$2'),
        )
    ).json();
    expect(result.reflection.result.categories).toHaveLength(7);
    expect(result.reflection.result.body.source).toBe('default');
    expect(JSON.stringify(result)).not.toContain('dateOfBirth');
    await page.reload();
    await page.getByRole('button', { name: 'Answers', exact: true }).click();
    await expect(page.getByRole('dialog').locator('li')).toHaveCount(28);
    await page.keyboard.press('Escape');
    await expect(
        page.getByRole('button', { name: 'Answers', exact: true }),
    ).toBeFocused();
    await page.getByRole('button', { name: 'Log in to save' }).click();
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await page.getByRole('button', { name: 'Preview first visit' }).click();
    await expect(
        page.getByRole('heading', {
            name: 'What should we call you?',
            exact: true,
        }),
    ).toBeVisible();
    await page.getByLabel('What should we call you?').fill('Demo visitor');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel('Date of birth', { exact: true }).fill('2010-01-01');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page
        .getByRole('radio', { name: 'Female reference', exact: true })
        .click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel('Height in centimetres').fill('160');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel('Weight in kilograms').fill('50');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel('Measurement date').fill('2026-11-01');
    await page
        .getByRole('button', { name: 'Save profile and continue' })
        .click();
    await expect(page).toHaveURL(/\/dashboard\?session=.*preview=/);
    expect(page.url()).not.toBe(guestUrl);
    const beforeSave = await (
        await page.request.get('/api/v1/reflections?limit=50')
    ).json();
    expect(beforeSave.items).toHaveLength(12);
    expect(
        beforeSave.items.every((item: { sample: boolean }) => item.sample),
    ).toBe(true);
    await page
        .getByRole('button', { name: 'Save this check-in', exact: true })
        .click();
    await expect(
        page.locator('[data-reflection-date]').filter({ hasText: '(Saved)' }),
    ).toBeVisible();
    const savedUrl = page.url();
    const savedId = new URL(savedUrl).searchParams.get('id');
    const savedWeek = await (
        await page.request.get(`/api/v1/reflections/${savedId}`)
    ).json();
    expect(savedWeek.revision).toBe(1);
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await selectOption(page, page.getByLabel('File format'), {
        label: 'JSON',
    });
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download export' }).click();
    const download = await downloadPromise;
    const exportData = JSON.parse(
        await readFile((await download.path())!, 'utf8'),
    );
    expect(exportData.answers).toHaveLength(28);
    expect(exportData.result.code).toBe(result.reflection.result.code);
    expect(JSON.stringify(exportData)).not.toMatch(
        /dateOfBirth|2010-01-01|ageAtMeasurement|referenceSex/,
    );
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Update this week' }).click();
    await expect(page.getByRole('radio')).toHaveCount(5);
    await page.getByRole('radio').nth(0).check();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    for (let i = 1; i < 28; i++) {
        await expect(
            page.getByText(`Question ${i + 1} of 28`, { exact: true }),
        ).toBeVisible();
        await page.getByRole('radio').nth(2).check();
        await page
            .getByRole('button', {
                name: i === 27 ? 'Finish' : 'Next',
                exact: true,
            })
            .click();
    }
    await page
        .getByRole('button', { name: 'Save this check-in', exact: true })
        .click();
    await expect(page).toHaveURL(savedUrl);
    await expect(
        page.locator('[data-reflection-date]').filter({ hasText: '(Saved)' }),
    ).toBeVisible();
    const updatedWeek = await (
        await page.request.get(`/api/v1/reflections/${savedId}`)
    ).json();
    expect(updatedWeek.revision).toBe(2);
    await page.reload();
    await page.getByRole('button', { name: 'About this result' }).click();
    await expect(
        page.getByText('This build comes from your measurement profile.', {
            exact: true,
        }),
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
});
test('required questions block incomplete finishes and request failures retain selected answers', async ({
    page,
}) => {
    test.slow();
    await openAgeGatedCheckin(page);
    await expect(
        page.getByRole('button', { name: 'Not sure', exact: true }),
    ).toHaveCount(0);
    await page.route('**/api/v1/checkins/*/draft', (route) =>
        route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({
                error: {
                    code: 'UNAVAILABLE',
                    message:
                        'The demo service is temporarily unavailable. Try again.',
                    retryable: true,
                },
            }),
        }),
    );
    await page.getByRole('radio').nth(2).check();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText(
        'temporarily unavailable',
    );
    await page.getByRole('button', { name: 'Keep answering' }).click();
    await expect(page.getByRole('radio').nth(2)).toBeChecked();
    await page.unroute('**/api/v1/checkins/*/draft');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    await page.locator('[data-question-progress]').nth(27).click();
    await expect(
        page.getByText('Question 28 of 28', { exact: true }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Not sure', exact: true }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    await expect(
        page.getByText('Answer every required question before finishing.'),
    ).toBeVisible();
    await page.locator('[data-question-progress]').nth(0).click();
    await chooseWeek(page);
    await expect(
        page.getByLabel('Weekly code').filter({ visible: true }),
    ).not.toContainText('???');
});
test('examples, trends, comparison, form filters and data controls work', async ({
    page,
}, testInfo) => {
    test.slow();
    await previewLogin(page);
    await page.route('**/api/v1/reflections?*', async (route) => {
        const response = await route.fetch();
        const body = await response.json();
        if (body.items?.length > 1) {
            body.items[1].result.versions.questionnaire =
                'next-questionnaire-test';
            body.items[1].result.versions.scoring = 'next-scoring-test';
        }
        await route.fulfill({ response, json: body });
    });
    await page.goto('/dashboard');
    await page
        .getByRole('button', { name: 'About this example', exact: true })
        .click();
    await expect(
        page.getByRole('heading', { name: 'Form and build', exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('about-sample.png') });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Trends', exact: true }).click();
    await expect(page.locator('[data-trend-series]')).toHaveCount(1);
    for (const name of ['Feelings', 'Pressure', 'Energy'])
        await page.getByRole('button', { name, exact: true }).click();
    await expect(page.locator('[data-trend-series]')).toHaveCount(4);
    expect(
        await page
            .locator('[data-trend-series]')
            .evaluateAll(
                (nodes) =>
                    new Set(nodes.map((node) => node.getAttribute('stroke')))
                        .size,
            ),
    ).toBe(4);
    await expect(page.getByRole('dialog')).not.toContainText('undefined');
    expect(
        await page.locator('[data-trend-series="rest"] path').count(),
    ).toBeGreaterThan(1);
    await page.getByRole('button', { name: 'Rest', exact: true }).click();
    await expect(page.locator('[data-trend-series]')).toHaveCount(3);
    await page.getByRole('button', { name: 'Rest', exact: true }).click();
    await selectOption(
        page,
        page.getByRole('combobox', { name: 'Week', exact: true }),
        { index: 5 },
    );
    await page.screenshot({ path: testInfo.outputPath('weekly-trends.png') });
    await page.getByText('View data table', { exact: true }).click();
    await expect(page.getByRole('dialog').locator('tbody tr')).toHaveCount(12);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Compare', exact: true }).click();
    await selectOption(page, page.getByLabel('Compare with'), { index: 1 });
    await expect(
        page
            .getByRole('dialog')
            .getByRole('region', { name: 'T-score comparison' }),
    ).toBeVisible();
    await expect(page.getByRole('dialog').locator('section')).toHaveCount(3);
    await expect(page.getByRole('dialog')).not.toContainText('%');
    await page.keyboard.press('Escape');
    await page.goto('/mimu-forms');
    await expect(page.locator('main li')).toHaveCount(16);
    await page.getByRole('button', { name: 'Rested', exact: true }).click();
    await expect(page.locator('main li')).toHaveCount(8);
    await page.locator('main li a').first().click();
    await expect(
        page.getByText('Medium build shown', { exact: false }),
    ).toBeVisible();
    await page
        .getByRole('button', { name: 'Copy form code', exact: true })
        .click();
    await expect(
        page
            .getByRole('button', { name: 'Code copied', exact: true })
            .or(
                page.getByRole('status').filter({ hasText: 'Select and copy' }),
            ),
    ).toBeVisible();
    await page.goto('/settings');
    await selectOption(page, page.getByLabel('Start my week on'), {
        label: 'Sunday',
    });
    await page.getByLabel('Reduce interface motion').check();
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByRole('status')).toContainText('Preferences saved');
    await page.reload();
    await expect(page.getByLabel('Start my week on')).toContainText('Sunday');
    await page.goto('/account-settings');
    await page.getByRole('button', { name: 'Edit display name' }).click();
    await page.getByLabel('What should we call you?').fill('Guest data');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('status')).toContainText('Profile saved');
    await expect(page.getByText('Guest data', { exact: true })).toBeVisible();
    await page
        .getByRole('button', { name: 'Clear my demo data', exact: true })
        .click();
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Keep my data' })
        .click();
    await expect(page.getByText('Guest data', { exact: true })).toBeVisible();
    await page
        .getByRole('button', { name: 'Clear my demo data', exact: true })
        .click();
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Clear my demo data', exact: true })
        .click();
    await expect(
        page.getByText('Your profile starts after sign-in.', { exact: true }),
    ).toBeVisible();
});
test.describe('phone questionnaire', () => {
    test.use({ viewport: { width: 320, height: 700 } });
    test('questions and notes fit without scrolling the page', async ({
        page,
    }, testInfo) => {
        await openAgeGatedCheckin(page);
        await selectOption(
            page,
            page.getByRole('combobox', { name: 'Question category' }),
            { label: 'Access' },
        );
        await expect(
            page.getByText('Question 25 of 28', { exact: true }),
        ).toBeVisible();
        await page.getByRole('radio').nth(2).check();
        for (let i = 0; i < 3; i++) {
            await page
                .getByRole('button', { name: 'Next', exact: true })
                .click();
            await expect(
                page.getByText(`Question ${26 + i} of 28`, { exact: true }),
            ).toBeVisible();
            await page.getByRole('radio').nth(2).check();
        }
        await page.getByRole('button', { name: 'Add a weekly note' }).click();
        await page
            .getByRole('textbox', { name: 'Weekly note' })
            .fill('A quiet week.');
        await page.getByRole('button', { name: 'Keep note' }).click();
        await expect(
            page.getByRole('button', { name: 'Edit weekly note' }),
        ).toBeVisible();
        await expect(
            page.getByRole('button', {
                name: 'Finish',
                exact: true,
            }),
        ).toBeInViewport();
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        await page.screenshot({
            path: testInfo.outputPath('questionnaire-320.png'),
        });
        await page.getByRole('button', { name: 'Exit', exact: false }).click();
        const sessionId = new URL(page.url()).searchParams.get('session');
        await page.getByRole('button', { name: 'Save draft and exit' }).click();
        await expect(page).toHaveURL(/\/dashboard$/);
        const draft = await (
            await page.request.get(`/api/v1/checkins/${sessionId}`)
        ).json();
        expect(draft.note).toBe('A quiet week.');
    });
});
test('week selection keeps the previous draft and deletion requires a choice', async ({
    page,
}) => {
    await openAgeGatedCheckin(page);
    const originalUrl = page.url();
    await page.getByRole('radio').nth(2).check();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: /^Change check-in week/ }).click();
    await page.getByLabel('A day in this week').fill('2026-10-28');
    await page.getByRole('button', { name: 'Open this week' }).click();
    await expect(
        page.getByText('Question 1 of 28', { exact: true }),
    ).toBeVisible();
    const sessionId = new URL(page.url()).searchParams.get('session');
    const session = await (
        await page.request.get(`/api/v1/checkins/${sessionId}`)
    ).json();
    expect(session.weekStart).toBe('2026-10-26');
    const preview = await (
        await page.request.post(`/api/v1/checkins/${sessionId}/submit`, {
            data: {
                answers: session.questions.map(
                    (question: { id: string; choices: { id: string }[] }) => ({
                        questionId: question.id,
                        choiceId: question.choices[2].id,
                    }),
                ),
                note: '',
                expectedRevision: session.revision,
                idempotencyKey: 'week-selection-submit',
            },
        })
    ).json();
    await page.request.post('/api/v1/auth/preview', {
        data: { mode: 'first' },
    });
    await acknowledgeProfile(page);
    const saved = await (
        await page.request.post(`/api/v1/checkins/${sessionId}/save`, {
            data: {
                previewId: preview.previewId,
                idempotencyKey: 'week-selection-save',
            },
        })
    ).json();
    await page.goto(originalUrl);
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    await page.goto(`/dashboard?id=${saved.id}`);
    await page
        .getByRole('button', { name: 'Delete this week', exact: true })
        .click();
    await page
        .getByRole('button', { name: 'Keep this week', exact: true })
        .click();
    await expect(
        page.locator('[data-reflection-date]').filter({ hasText: '(Saved)' }),
    ).toBeVisible();
    await page
        .getByRole('button', { name: 'Delete this week', exact: true })
        .click();
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Delete this week', exact: true })
        .click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect
        .poll(async () =>
            (
                await (
                    await page.request.get('/api/v1/reflections?limit=50')
                ).json()
            ).items.some((item: { id: string }) => item.id === saved.id),
        )
        .toBe(false);
    await expect(
        page.getByRole('button', { name: 'About this example', exact: true }),
    ).toBeVisible();
});
test('profile units, menu sign-out and locally drawn Mimu artwork work', async ({
    page,
}) => {
    test.slow();
    await previewLogin(page);
    await page.goto('/account-settings');
    await page.getByRole('button', { name: 'Edit height' }).click();
    await page.getByLabel('Height in centimetres').fill('182.8');
    await selectOption(page, page.getByLabel('Height units'), {
        label: 'Feet and inches',
    });
    await expect(page.getByLabel('Feet', { exact: true })).toHaveValue('6');
    await expect(page.getByLabel('Inches', { exact: true })).toHaveValue('0');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('status')).toContainText('Profile saved');
    await expect(page.getByText('6 ft 0 in')).toBeVisible();

    await page.getByRole('button', { name: 'Edit weight' }).click();
    await selectOption(page, page.getByLabel('Weight units'), {
        label: 'Pounds',
    });
    await expect(page.getByLabel('Weight in pounds')).toHaveValue('');
    await page.getByLabel('Weight in pounds').fill('120');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('status')).toContainText('Profile saved');
    await expect(page.getByText('120 lb')).toBeVisible();

    await page
        .getByRole('button', { name: 'Edit measurement details' })
        .click();
    await selectOption(page, page.getByLabel('Measurement source'), {
        label: 'Estimated',
    });
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('status')).toContainText('Profile saved');
    await page.reload();
    await expect(page.getByText('120 lb')).toBeVisible();
    await page
        .getByRole('button', { name: 'Clear measurement fields' })
        .click();
    await expect(page.getByRole('status')).toContainText('Profile saved');
    await expect(page.getByText('120 lb')).toHaveCount(0);
    await page.goto('/login');
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await page.getByRole('button', { name: 'Close dialog' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await page.getByRole('button', { name: 'Preview returning visit' }).click();
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('button', { name: 'Sign out of demo' }).click();
    await expect
        .poll(
            async () =>
                (await (await page.request.get('/api/v1/account')).json())
                    .signedIn,
        )
        .toBe(false);
    await previewLogin(page, 'returning');
    const mediaRequests: string[] = [];
    page.on('request', (request) => {
        if (new URL(request.url()).pathname.startsWith('/media/'))
            mediaRequests.push(request.url());
    });
    await page.goto('/dashboard');
    for (const name of [/Sleepy Mimu/, /Sunny Mimu/]) {
        await page
            .getByRole('button', {
                name: new RegExp(name.source + '.*Sample week'),
            })
            .first()
            .click();
        const mimu = page
            .locator('main')
            .getByRole('img', { name })
            .filter({ visible: true })
            .first();
        await expect(mimu).toBeVisible();
        await expect
            .poll(() =>
                mimu.evaluate((node) =>
                    node instanceof HTMLCanvasElement
                        ? node.width
                        : (node as HTMLImageElement).naturalWidth,
                ),
            )
            .toBe(64);
    }
    await expect(
        page.getByRole('button', { name: 'Retry artwork', exact: true }),
    ).toHaveCount(0);
    expect(mediaRequests).toEqual([]);
});

test.beforeEach(async ({ page }) => {
    await manualQuestions(page);
});
