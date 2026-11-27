import { expect, test, type Page } from '@playwright/test';
import { createPreview } from './setup';

const SUPABASE_ORIGIN = 'https://fake.supabase.co';
const USER_ID = '11111111-1111-1111-1111-111111111111';

type SavedReflection = {
    id: string;
    weekStart: string;
    weekEnd: string;
    createdAt: string;
    updatedAt: string;
    revision: number;
    sample: boolean;
    sampleEdited: boolean;
    result: unknown;
};

async function mockAuthOnlySupabase(page: Page) {
    let directRestCalls = 0;
    await page.route(`${SUPABASE_ORIGIN}/**`, async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.startsWith('/rest/v1/')) {
            directRestCalls++;
            await route.fulfill({
                status: 403,
                contentType: 'application/json',
                body: JSON.stringify({
                    message: 'Browser must not query Supabase PostgREST.',
                }),
            });
            return;
        }
        if (url.pathname === '/auth/v1/authorize') {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ url: 'http://127.0.0.1:4173/login' }),
            });
            return;
        }
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ user: { id: USER_ID } }),
        });
    });
    return () => directRestCalls;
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

test('guest result survives Google redirect, saves and loads history only through Miru API', async ({
    page,
}) => {
    test.slow();
    const savedItems: SavedReflection[] = [];
    const directRestCalls = await mockAuthOnlySupabase(page);

    // 1. Guest finishes the questionnaire and sees a result.
    const { url, session, preview } = await createPreview(page);
    await page.goto(url);
    await expect(page.locator('[data-stat-row]')).toHaveCount(7);
    await expect(
        page.getByRole('button', { name: 'Log in to save' }),
    ).toBeVisible();

    // 2. Pressing Save while signed out preserves the guest draft and sends
    // the guest to login.
    await page.getByRole('button', { name: 'Log in to save' }).click();
    await expect(page).toHaveURL(/\/login\?returnTo=/);
    const storedDraft = await page.evaluate(() =>
        localStorage.getItem('miru-draft'),
    );
    expect(storedDraft).not.toBeNull();
    expect(JSON.parse(storedDraft!)).toMatchObject({
        sessionId: session.id,
        previewId: preview.previewId,
    });

    // 3. Mocked sign-in: seed a Supabase auth session and simulate an OAuth
    // return to bare /login (without ?returnTo=) while mocking Miru's live
    // reflections & save endpoints so zero direct Supabase DB calls happen.
    await seedSession(page);
    let saveAuthHeader = '';
    await page.route('**/api/v1/reflections**', async (route) => {
        const pathname = new URL(route.request().url()).pathname;
        if (pathname === '/api/v1/reflections') {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ items: savedItems, nextCursor: null }),
            });
            return;
        }
        const id = pathname.split('/').at(-1);
        const match = savedItems.find((item) => item.id === id);
        await route.fulfill({
            status: match ? 200 : 404,
            contentType: 'application/json',
            body: JSON.stringify(
                match ?? {
                    error: {
                        code: 'NOT_FOUND',
                        message: 'Not found',
                        retryable: false,
                    },
                },
            ),
        });
    });
    await page.route('**/api/v1/checkins/*/save', async (route) => {
        saveAuthHeader = route.request().headers()['authorization'] || '';
        const now = new Date().toISOString();
        const saved: SavedReflection = {
            ...preview.reflection,
            id: `row-${savedItems.length + 1}`,
            createdAt: now,
            updatedAt: now,
            revision: 1,
        };
        savedItems.unshift(saved);
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(saved),
        });
    });
    await page.goto('/login');
    await expect(page).toHaveURL(/\/dashboard\?session=.*preview=/);

    // 4. The guest draft is restored; the unsaved result is back.
    await expect(page.locator('[data-stat-row]')).toHaveCount(7);

    // 5. Save and history go exclusively through Miru's /api/v1 endpoints.
    await page.getByRole('button', { name: 'Save this check-in' }).click();
    await expect(page).toHaveURL(/\/dashboard\?id=/);
    await expect(page.locator('[data-stat-row]')).toHaveCount(7);
    await expect(page.getByText('Past weeks').first()).toBeVisible();
    expect(directRestCalls()).toBe(0);
    expect(saveAuthHeader).toBe('Bearer fake-access-token');
    expect(savedItems).toHaveLength(1);
    expect(savedItems[0]!.weekStart).toBe(session.weekStart);
    expect(savedItems[0]!.result).toEqual(preview.reflection.result);
});
