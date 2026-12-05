import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { previewLogin } from './setup';

test('the check-in reminder is off until turned on, downloads a calendar event and pauses', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await previewLogin(page);
    await page.goto('/dashboard');
    await expect(page.locator('[data-dew-pill]')).toBeVisible();
    await expect(page.locator('[data-reminder-notice]')).toHaveCount(0);

    await page.goto('/settings');
    const settings = page.locator('[data-reminder-settings]');
    const toggle = settings.getByRole('switch', {
        name: 'Remind me to check in',
    });
    await expect(toggle).not.toBeChecked();
    await expect(settings.getByLabel('Reminder time')).toHaveCount(0);

    await toggle.check();
    // Midnight makes the nudge due at any time of day.
    await settings.getByLabel('Reminder time').fill('00:00');
    const download = page.waitForEvent('download');
    await settings.getByRole('button', { name: 'Add to calendar' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('miru-check-in-reminder.ics');
    const ics = await readFile((await file.path())!, 'utf8');
    expect(ics).toContain("SUMMARY:Mimu's wondering how your day went");
    expect(ics).toContain('RRULE:FREQ=DAILY');
    expect(ics).toMatch(/DTSTART:\d{8}T000000/);
    expect(ics).not.toContain('TZID=');
    expect(ics).toContain('/checkin');
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByText('Preferences saved.')).toBeVisible();

    await page.goto('/dashboard');
    const notice = page.locator('[data-reminder-notice]');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("Mimu's wondering how your day went");
    await expect(
        notice.getByRole('link', { name: 'Check in', exact: true }),
    ).toHaveAttribute('href', '/checkin');

    await page.goto('/settings');
    await toggle.uncheck();
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByText('Preferences saved.')).toBeVisible();
    await page.goto('/dashboard');
    await expect(page.locator('[data-dew-pill]')).toBeVisible();
    await expect(page.locator('[data-reminder-notice]')).toHaveCount(0);
});

test('Not today puts the check-in nudge away until tomorrow', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await previewLogin(page);
    const account = await (await page.request.get('/api/v1/account')).json();
    await page.request.put('/api/v1/preferences', {
        data: {
            ...account.preferences,
            reminderEnabled: true,
            reminderTime: '00:00',
        },
    });
    await page.goto('/dashboard');
    const notice = page.locator('[data-reminder-notice]');
    await expect(notice).toBeVisible();
    await notice.getByRole('button', { name: 'Not today' }).click();
    await expect(notice).toHaveCount(0);
    await page.reload();
    await expect(page.locator('[data-dew-pill]')).toBeVisible();
    await expect(page.locator('[data-reminder-notice]')).toHaveCount(0);
});

test('reminder nudge still floats above an empty clearing on desktop and phone', async ({
    page,
}) => {
    await previewLogin(page);
    const account = await (await page.request.get('/api/v1/account')).json();
    await page.request.put('/api/v1/preferences', {
        data: {
            ...account.preferences,
            reminderEnabled: true,
            reminderTime: '00:00',
        },
    });
    await page.route('**/api/v1/reflections?*', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ items: [], nextCursor: null }),
        });
    });
    for (const viewport of [
        { width: 1280, height: 800 },
        { width: 360, height: 640 },
    ]) {
        await page.setViewportSize(viewport);
        await page.goto('/dashboard');
        const notice = page.locator('[data-reminder-notice]');
        await expect(notice).toBeVisible();
        const heading = page.getByRole('heading', {
            name: 'Room for your next check-in.',
        });
        await expect(heading).toBeVisible();
        const noticeBox = (await notice.boundingBox())!;
        const headingBox = (await heading.boundingBox())!;
        expect(noticeBox.y + noticeBox.height).toBeLessThanOrEqual(
            headingBox.y + 4,
        );
    }
});
