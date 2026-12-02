import { manualQuestions } from './setup';
import { expect, test } from '@playwright/test';
import { createPreview, previewLogin } from './setup';

test('guests can inspect their result without requesting private history', async ({
    page,
}, testInfo) => {
    const privateRequests: string[] = [];
    page.on('request', (request) => {
        if (new URL(request.url()).pathname.startsWith('/api/v1/reflections'))
            privateRequests.push(request.url());
    });
    const { url } = await createPreview(page);
    await page.goto(url);
    await expect(page.locator('[data-stat-row]')).toHaveCount(7);
    for (const name of ['Trends', 'Compare']) {
        await page.getByRole('button', { name, exact: true }).click();
        await expect(
            page
                .getByRole('dialog')
                .getByRole('link', { name: 'Log in to continue' }),
        ).toBeVisible();
        await page.keyboard.press('Escape');
    }
    await page.getByRole('button', { name: 'Answers', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('section[aria-label$=" answers"]')).toHaveCount(
        7,
    );
    await expect(dialog.locator('ol li')).toHaveCount(28);
    await expect(
        dialog.getByRole('heading', { name: 'Weekly note', exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('grouped-answers.png') });
    await page.keyboard.press('Escape');
    expect(privateRequests).toEqual([]);
    await expect(page.locator('body')).not.toContainText('\u00b7');
    await expect(
        page.getByRole('button', { name: 'Log in to save' }),
    ).toBeVisible();
});

test('sample edits, deletion and returning login retain provenance and clear private views on logout', async ({
    page,
}) => {
    test.slow();
    await previewLogin(page);
    const history = await (
        await page.request.get('/api/v1/reflections?limit=50')
    ).json();
    expect(history.items).toHaveLength(12);
    const sample = history.items[0];
    await page.goto(`/dashboard?id=${sample.id}`);
    await expect(page.locator('[data-reflection-date]')).toContainText(
        '(Sample Week)',
    );
    await page
        .getByRole('link', { name: 'Update this week', exact: true })
        .click();
    await expect(page.getByRole('radio')).toHaveCount(5);
    await page.getByRole('radio').nth(0).check();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    for (let i = 1; i < 16; i++) {
        await expect(
            page.getByText(`Question ${i + 1} of 28`, { exact: true }),
        ).toBeVisible();
        await page.getByRole('radio').nth(2).check();
        await page.getByRole('button', { name: 'Next', exact: true }).click();
    }
    await page.getByRole('button', { name: 'Access', exact: false }).click();
    for (let i = 0; i < 4; i++)
        await page
            .getByRole('button', {
                name: i === 3 ? 'Finish' : 'Next',
                exact: true,
            })
            .click();
    await page
        .getByRole('button', { name: 'Save this check-in', exact: true })
        .click();
    await expect(page).toHaveURL(new RegExp(`/dashboard\\?id=${sample.id}$`));
    await expect(
        page
            .locator('[data-reflection-date]')
            .filter({ hasText: '(Edited Sample Week)' }),
    ).toBeVisible();
    const edited = await (
        await page.request.get(`/api/v1/reflections/${sample.id}`)
    ).json();
    expect(edited.revision).toBe(2);
    expect(edited.sampleEdited).toBe(true);
    expect(edited.result.releaseId).toBe(sample.result.releaseId);
    expect(edited.result.profileRevision).toBe(sample.result.profileRevision);
    await page
        .getByRole('button', { name: 'Delete this week', exact: true })
        .click();
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Delete this week', exact: true })
        .click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('button', { name: 'Sign out of demo' }).click();
    await expect(
        page.getByRole('link', {
            name: 'Log in to a test account',
            exact: true,
        }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'About this example', exact: true }),
    ).toHaveCount(0);
    await page.goto('/login');
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await page.getByRole('button', { name: 'Preview returning visit' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    const after = await (
        await page.request.get('/api/v1/reflections?limit=50')
    ).json();
    expect(after.items).toHaveLength(11);
    expect(
        after.items.some((item: { id: string }) => item.id === sample.id),
    ).toBe(false);
});

test('a guest preview replaces an owned sample only after explicit confirmation', async ({
    page,
}) => {
    await previewLogin(page);
    const history = await (
        await page.request.get('/api/v1/reflections?limit=50')
    ).json();
    const sample = history.items[0];
    await page.request.post('/api/v1/auth/signout');
    const { url } = await createPreview(page, sample.weekStart);
    await page.goto(url);
    await page.getByRole('button', { name: 'Log in to save' }).click();
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await page.getByRole('button', { name: 'Preview returning visit' }).click();
    await expect(page).toHaveURL(/\/dashboard\?session=.*preview=/);
    await page
        .getByRole('button', { name: 'Save this check-in', exact: true })
        .click();
    await expect(
        page.getByRole('dialog').getByRole('heading', {
            name: 'Replace this sample week?',
            exact: true,
        }),
    ).toBeVisible();
    const before = await (
        await page.request.get(`/api/v1/reflections/${sample.id}`)
    ).json();
    expect(before.sample).toBe(true);
    expect(before.revision).toBe(1);
    await page
        .getByRole('button', { name: 'Replace sample with my check-in' })
        .click();
    await expect(page).toHaveURL(new RegExp(`/dashboard\\?id=${sample.id}$`));
    await expect(
        page.locator('[data-reflection-date]').filter({ hasText: '(Saved)' }),
    ).toBeVisible();
    const saved = await (
        await page.request.get(`/api/v1/reflections/${sample.id}`)
    ).json();
    expect(saved.sample).toBe(false);
    expect(saved.revision).toBe(2);
    expect(saved.sampleEdited).toBe(false);
    expect(
        (await (await page.request.get('/api/v1/reflections?limit=50')).json())
            .items,
    ).toHaveLength(12);
});

test.beforeEach(async ({ page }) => {
    await manualQuestions(page);
});
