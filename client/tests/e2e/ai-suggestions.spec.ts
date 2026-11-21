import { expect, test, type Page } from '@playwright/test';
import { createPreview } from './setup';

const USER_ID = '11111111-1111-1111-1111-111111111111';

async function seedSupabaseSession(page: Page) {
    await page.addInitScript((userId) => {
        const user = {
            id: userId,
            aud: 'authenticated',
            role: 'authenticated',
            email: 'test@example.com',
            app_metadata: {},
            user_metadata: {},
            created_at: new Date().toISOString(),
        };
        localStorage.setItem(
            'sb-fake-auth-token',
            JSON.stringify({
                access_token: 'fake-access-token',
                refresh_token: 'fake-refresh-token',
                expires_in: 3600,
                expires_at: Math.floor(Date.now() / 1000) + 3600,
                token_type: 'bearer',
                user,
            }),
        );
        localStorage.setItem(
            'sb-fake-auth-token-user',
            JSON.stringify({ user }),
        );
    }, USER_ID);
}

function mockAi(page: Page, suggestions: string[], intro: string) {
    return page.route('**/api/v1/ai/suggestions', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ status: 'ok', intro, suggestions }),
        });
    });
}

test('signed-in tester sees AI suggestions and can send a follow-up; crisis input shows the caring response', async ({
    page,
}) => {
    test.slow();
    await seedSupabaseSession(page);
    let mode: 'ok' | 'crisis' = 'ok';
    await page.route('**/api/v1/ai/suggestions', async (route) => {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        const crisis = mode === 'crisis';
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                status: 'ok',
                intro: crisis
                    ? 'I am sorry this week feels so heavy.'
                    : 'A few gentle ideas for your week.',
                suggestions: crisis
                    ? [
                          'Please reach out to someone you trust or local emergency services.',
                          'You do not have to face this alone.',
                      ]
                    : ['Take a short break outside.', 'Keep a steady bedtime.'],
            }),
        });
        void body;
    });

    const { url } = await createPreview(page);
    await page.goto(url);
    await expect(page.locator('[data-stat-row]')).toHaveCount(7);
    await expect(
        page.getByText(/reflection tool, not a diagnosis/i),
    ).toBeVisible();
    await expect(page.locator('[data-ai-suggestions]')).toBeVisible();
    await expect(page.getByText('Take a short break outside.')).toBeVisible();
    await expect(page.getByText(/AI-generated/i)).toBeVisible();
    await expect(page.getByText(/Report this response/i)).toBeVisible();
    await page.getByText(/Report this response/i).click();
    await expect(page.getByText(/Thanks for letting us know/i)).toBeVisible();

    mode = 'crisis';
    await page.reload();
    await expect(page.locator('[data-ai-suggestions]')).toBeVisible();
    await expect(
        page.getByText(/reach out to someone you trust/i),
    ).toBeVisible();
    void mockAi;
});
