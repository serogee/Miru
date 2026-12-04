import { expect, test } from '@playwright/test';
import { openAgeGatedCheckin } from './setup';

test('guests enter today’s check-in without a profile survey or sign-in', async ({
    page,
}) => {
    await openAgeGatedCheckin(page, '/checkin-test', 16);
    await expect(page).toHaveURL(/\/checkin\?session=/);
    const id = new URL(page.url()).searchParams.get('session');
    const session = await (
        await page.request.get(`/api/v1/checkins/${id}`)
    ).json();
    expect(session.entryDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await page.reload();
    await expect(page.getByRole('radio')).toHaveCount(5);
    expect(
        (await (await page.request.get('/api/v1/account')).json()).setupStatus,
    ).toBe('not-started');
    await expect(page.getByLabel('Date of birth', { exact: true })).toHaveCount(
        0,
    );
});

test('a new returning-demo visitor still starts with profile and a known account resumes', async ({
    page,
}) => {
    await page.goto('/login?returnTo=%2Fcheckin-test');
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await page.getByRole('button', { name: 'Preview returning visit' }).click();
    await expect(page).toHaveURL(/\/welcome\?returnTo=/);
    await page.getByLabel('What should we call you?').fill('Returning reader');
    await page.getByRole('button', { name: 'Step 6: Review' }).click();
    await page
        .getByRole('button', { name: 'Save profile and continue' })
        .click();
    await expect(page.locator('[data-age-gate]')).toBeVisible();
    await page.getByLabel('How old are you? (in years)').fill('16');
    await page
        .getByRole('button', { name: 'Start check-in', exact: true })
        .click();
    await expect(page.getByRole('radio')).toHaveCount(5);
    const id = new URL(page.url()).searchParams.get('session');
    expect(
        (await (await page.request.get(`/api/v1/checkins/${id}`)).json())
            .entryDate,
    ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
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
    await page.goto('/login');
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await page.getByRole('button', { name: 'Preview returning visit' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(
        (await (await page.request.get('/api/v1/account')).json())
            .needsProfileSetup,
    ).toBe(false);
});
