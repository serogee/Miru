import { expect, test } from '@playwright/test';

test('guest setup preserves a requested week and does not repeat on refresh', async ({
    page,
}) => {
    await page.goto('/checkin-test?week=2026-10-28');
    await expect(page).toHaveURL(/\/welcome\?returnTo=/);
    await expect(
        page.getByLabel('Date of birth', { exact: true }),
    ).toBeVisible();
    await page
        .getByRole('button', { name: 'Continue without measurements' })
        .click();
    await expect(page).toHaveURL(/\/checkin\?session=/);
    await expect(page.getByRole('radio')).toHaveCount(6);
    const id = new URL(page.url()).searchParams.get('session');
    const session = await (
        await page.request.get(`/api/v1/checkins/${id}`)
    ).json();
    expect(session.weekStart).toBe('2026-10-26');
    await page.reload();
    await expect(page.getByRole('radio')).toHaveCount(6);
    expect(
        (await (await page.request.get('/api/v1/account')).json()).setupStatus,
    ).toBe('skipped');
});

test('a new returning-demo visitor still starts with profile and a known account resumes', async ({
    page,
}) => {
    await page.goto('/login?returnTo=%2Fcheckin-test%3Fweek%3D2026-10-28');
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await page.getByRole('button', { name: 'Preview returning visit' }).click();
    await expect(page).toHaveURL(/\/welcome\?returnTo=/);
    await page.getByLabel('What should we call you?').fill('Returning reader');
    await page
        .getByRole('button', { name: 'Save profile and continue' })
        .click();
    await expect(page.getByRole('radio')).toHaveCount(6);
    const id = new URL(page.url()).searchParams.get('session');
    expect(
        (await (await page.request.get(`/api/v1/checkins/${id}`)).json())
            .weekStart,
    ).toBe('2026-10-26');
    await page.goto('/dashboard');
    await page.locator('summary').filter({ hasText: 'Menu' }).click();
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
