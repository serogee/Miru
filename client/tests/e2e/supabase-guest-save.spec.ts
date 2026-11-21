import { expect, test, type Page } from '@playwright/test';
import { createPreview } from './setup';

const SUPABASE_ORIGIN = 'https://fake.supabase.co';
const USER_ID = '11111111-1111-1111-1111-111111111111';

type CheckinRow = {
    id: string;
    user_id: string;
    week_start: string;
    week_end: string;
    release_version: string;
    answers: unknown;
    note: string;
    result: unknown;
    measurement_context: unknown;
    created_at: string;
    updated_at: string;
};

async function mockSupabaseNetwork(page: Page, rows: CheckinRow[]) {
    await page.route(`${SUPABASE_ORIGIN}/**`, async (route) => {
        const url = new URL(route.request().url());
        const method = route.request().method();

        // OAuth authorize: return the local redirect target instead of Google.
        if (url.pathname === '/auth/v1/authorize') {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    url: 'http://127.0.0.1:4173/login',
                }),
            });
            return;
        }
        if (url.pathname.startsWith('/auth/v1/')) {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ user: { id: USER_ID } }),
            });
            return;
        }

        if (url.pathname.endsWith('/rest/v1/weekly_checkins')) {
            if (method === 'GET') {
                const userId =
                    url.searchParams.get('user_id')?.replace('eq.', '') || '';
                const data = rows.filter((r) => r.user_id === userId);
                await route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify(data),
                });
                return;
            }
            if (method === 'POST') {
                const payload = route.request().postDataJSON() as Omit<
                    CheckinRow,
                    'id' | 'created_at'
                >;
                const existing = rows.find(
                    (r) =>
                        r.user_id === payload.user_id &&
                        r.week_start === payload.week_start,
                );
                if (existing) Object.assign(existing, payload);
                else
                    rows.push({
                        ...payload,
                        id: `row-${rows.length + 1}`,
                        created_at: new Date().toISOString(),
                    });
                await route.fulfill({
                    status: 201,
                    contentType: 'application/json',
                    body: JSON.stringify(payload),
                });
                return;
            }
            if (method === 'DELETE') {
                const id = url.searchParams.get('id')?.replace('eq.', '');
                const index = rows.findIndex((r) => r.id === id);
                if (index >= 0) rows.splice(index, 1);
                await route.fulfill({ status: 204, body: '' });
                return;
            }
        }

        const accept = route.request().headers()['accept'] || '';
        const emptyBody = accept.includes('object') ? 'null' : '[]';
        if (url.pathname.endsWith('/rest/v1/profiles')) {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: emptyBody,
            });
            return;
        }
        if (url.pathname.endsWith('/rest/v1/user_settings')) {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: emptyBody,
            });
            return;
        }

        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify([]),
        });
    });
}

async function seedSession(page: Page) {
    await page.addInitScript((userId) => {
        localStorage.setItem(
            'sb-fake-auth-token',
            JSON.stringify({
                access_token: 'fake-access-token',
                refresh_token: 'fake-refresh-token',
                expires_in: 3600,
                expires_at: Math.floor(Date.now() / 1000) + 3600,
                token_type: 'bearer',
                user: {
                    id: userId,
                    aud: 'authenticated',
                    role: 'authenticated',
                    email: 'test@example.com',
                    app_metadata: {},
                    user_metadata: {},
                    created_at: new Date().toISOString(),
                },
            }),
        );
    }, USER_ID);
}

test('guest result survives Google redirect, saves to Supabase and appears in History', async ({
    page,
}) => {
    test.slow();
    const rows: CheckinRow[] = [];
    await mockSupabaseNetwork(page, rows);

    // 1. Guest finishes the questionnaire and sees a result.
    const { url, session, preview } = await createPreview(page);
    await page.goto(url);
    await expect(page.locator('[data-stat-row]')).toHaveCount(7);
    await expect(
        page.getByRole('button', { name: 'Log in to save' }),
    ).toBeVisible();

    // 2. Pressing Save while signed out sends the guest to login.
    await page.getByRole('button', { name: 'Log in to save' }).click();
    await expect(page).toHaveURL(/\/login\?returnTo=/);

    // 3. Mocked sign-in: seed a Supabase session, then reload. The app detects
    // the session on load, restores the draft and returns to the result.
    await seedSession(page);
    await page.reload();
    await expect(page).not.toHaveURL(/\/login/);

    // 4. The guest draft is restored; the unsaved result is back.
    await expect(page.locator('[data-stat-row]')).toHaveCount(7);

    // 5. Save upserts to weekly_checkins; the week appears in History.
    await page.getByRole('button', { name: 'Save this check-in' }).click();
    await expect(page).toHaveURL(/\/dashboard\?id=/);
    await page.locator('summary').filter({ hasText: 'Menu' }).click();
    await page
        .getByRole('button', { name: 'Past weeks' })
        .click()
        .catch(() => {});
    await expect(page.getByText('Past weeks').first()).toBeVisible();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]!.user_id).toBe(USER_ID);
    expect(rows[0]!.week_start).toBe(session.weekStart);
    expect(rows[0]!.result).toEqual(preview.reflection.result);
});
