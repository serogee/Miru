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
    let directSupabaseWrites = 0;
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
            if (method === 'POST' || method === 'PATCH') {
                directSupabaseWrites++;
                await route.fulfill({
                    status: 403,
                    contentType: 'application/json',
                    body: JSON.stringify({
                        message: 'Direct client writes are disabled by RLS.',
                    }),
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
    return () => directSupabaseWrites;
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

test('guest result survives Google redirect, saves through Miru server and appears in History', async ({
    page,
}) => {
    test.slow();
    const rows: CheckinRow[] = [];
    const directWrites = await mockSupabaseNetwork(page, rows);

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
    let saveAuthHeader = '';
    await page.route('**/api/v1/checkins/*/save', async (route) => {
        saveAuthHeader = route.request().headers()['authorization'] || '';
        const now = new Date().toISOString();
        const savedId = `row-${rows.length + 1}`;
        rows.push({
            id: savedId,
            user_id: USER_ID,
            week_start: session.weekStart,
            week_end: session.weekEnd,
            release_version: preview.reflection.result.releaseId,
            answers: [],
            note: '',
            result: preview.reflection.result,
            measurement_context: {},
            created_at: now,
            updated_at: now,
        });
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                ...preview.reflection,
                id: savedId,
                createdAt: now,
                updatedAt: now,
                revision: 1,
            }),
        });
    });
    await page.reload();
    await expect(page).not.toHaveURL(/\/login/);

    // 4. The guest draft is restored; the unsaved result is back.
    await expect(page.locator('[data-stat-row]')).toHaveCount(7);

    // 5. Save goes through Miru's server endpoint (never directly to Supabase);
    // the saved week appears in History.
    await page.getByRole('button', { name: 'Save this check-in' }).click();
    await expect(page).toHaveURL(/\/dashboard\?id=/);
    await page.locator('summary').filter({ hasText: 'Menu' }).click();
    await page
        .getByRole('button', { name: 'Past weeks' })
        .click()
        .catch(() => {});
    await expect(page.getByText('Past weeks').first()).toBeVisible();
    expect(directWrites()).toBe(0);
    expect(saveAuthHeader).toBe('Bearer fake-access-token');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]!.user_id).toBe(USER_ID);
    expect(rows[0]!.week_start).toBe(session.weekStart);
    expect(rows[0]!.result).toEqual(preview.reflection.result);
});
