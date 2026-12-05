import { expect, test } from '@playwright/test';
import { createPreview, openAgeGatedCheckin, previewLogin } from './setup';

test.describe('unsaved check-in leave prompt', () => {
    test('prompts to save when leaving an unsaved preview, allows safe routes without prompting, and saves on confirmation', async ({
        page,
    }) => {
        await previewLogin(page, 'first');
        const { url } = await createPreview(page);
        await page.goto(url);
        await expect(
            page.getByRole('button', {
                name: 'Save this check-in',
                exact: true,
            }),
        ).toBeVisible();

        // Moving to another page prompts to save or leave without saving.
        await page
            .getByRole('link', { name: 'Mimu forms', exact: true })
            .click();
        await expect(
            page.getByRole('heading', {
                name: 'Save your check-in before leaving?',
            }),
        ).toBeVisible();

        // Staying cancels navigation and keeps the preview intact.
        await page.getByRole('button', { name: 'Stay', exact: true }).click();
        await expect(page).toHaveURL(/\/dashboard\?session=.*preview=/);

        // Moving to "Review answers" causes no loss and does not prompt.
        await page
            .getByRole('link', { name: 'Review answers', exact: true })
            .click();
        await expect(page).toHaveURL(/\/checkin\?session=/);
        await expect(
            page.getByRole('heading', {
                name: 'Save your check-in before leaving?',
            }),
        ).toHaveCount(0);

        // Returning to the unsaved preview and choosing "Save and continue"
        // saves the check-in and completes navigation to the target page.
        await page.goto(url);
        await expect(
            page.getByRole('button', {
                name: 'Save this check-in',
                exact: true,
            }),
        ).toBeVisible();
        await page
            .getByRole('link', { name: 'Mimu forms', exact: true })
            .click();
        await page
            .getByRole('button', { name: 'Save and continue', exact: true })
            .click();
        await expect(page).toHaveURL(/\/mimu-forms$/);

        // Confirm the check-in was saved and leaving a saved entry no longer prompts.
        await page.getByRole('link', { name: 'Clearing', exact: true }).click();
        await expect(page).toHaveURL(/\/dashboard/);
        await expect(
            page.getByRole('button', {
                name: 'Save this check-in',
                exact: true,
            }),
        ).toHaveCount(0);
        await page
            .getByRole('link', { name: 'Mimu forms', exact: true })
            .click();
        await expect(page).toHaveURL(/\/mimu-forms$/);
        await expect(
            page.getByRole('heading', {
                name: 'Save your check-in before leaving?',
            }),
        ).toHaveCount(0);
    });

    test('allows leaving an unsaved guest preview without saving', async ({
        page,
    }) => {
        const { url } = await createPreview(page);
        await page.goto(url);
        await expect(
            page.getByRole('button', { name: 'Log in to save', exact: true }),
        ).toBeVisible();

        await page.getByRole('link', { name: /miru/i }).first().click();
        await expect(
            page.getByRole('heading', {
                name: 'Save your check-in before leaving?',
            }),
        ).toBeVisible();
        await expect(
            page.getByRole('button', {
                name: 'Leave without saving',
                exact: true,
            }),
        ).toBeVisible();

        await page
            .getByRole('button', { name: 'Leave without saving', exact: true })
            .click();
        await expect(page).toHaveURL(/\/$/);
    });

    test('does not prompt when leaving /checkin with no unsaved draft changes', async ({
        page,
    }) => {
        await previewLogin(page, 'first');
        await openAgeGatedCheckin(page);
        await expect(page).toHaveURL(/\/checkin\?session=/);

        // Zero unsaved local edits -> clicking the logo navigates straight home without a prompt.
        await page.getByRole('link', { name: /miru/i }).first().click();
        await expect(page).toHaveURL(/\/$/);
        await expect(
            page.getByRole('heading', {
                name: 'Save your check-in draft before leaving?',
            }),
        ).toHaveCount(0);
    });

    test('prompts to save draft when leaving /checkin with unsaved local changes', async ({
        page,
    }) => {
        await previewLogin(page, 'first');
        await openAgeGatedCheckin(page);
        const sessionId = new URL(page.url()).searchParams.get('session');
        expect(sessionId).toBeTruthy();

        // Intercept draft PUT briefly so an answer selection is guaranteed to be
        // unsaved while clicking away via the header brand link.
        let releaseDraftSave!: () => void;
        const holdDraftSave = new Promise<void>((resolve) => {
            releaseDraftSave = resolve;
        });
        await page.route(`**/api/v1/checkins/${sessionId}`, async (route) => {
            if (route.request().method() === 'PUT') {
                await holdDraftSave;
            }
            await route.continue();
        });

        await page.getByRole('radio').nth(2).check();
        await page.getByRole('link', { name: /miru/i }).first().click();
        await expect(
            page.getByRole('heading', {
                name: 'Save your check-in draft before leaving?',
            }),
        ).toBeVisible();

        releaseDraftSave();
        await page
            .getByRole('button', { name: 'Save draft and leave', exact: true })
            .click();
        await expect(page).toHaveURL(/\/$/);

        const saved = await (
            await page.request.get(`/api/v1/checkins/${sessionId}`)
        ).json();
        expect(saved.answers).toHaveLength(1);
    });
});
