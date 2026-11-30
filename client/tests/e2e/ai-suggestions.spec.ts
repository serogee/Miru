import { expect, test, type Page } from '@playwright/test';
import { createPreview } from './setup';

const USER_ID = '11111111-1111-1111-1111-111111111111';

async function seedSupabaseSession(page: Page) {
    // Pages must talk only to Miru's API, never directly to Supabase PostgREST.
    await page.route('**/rest/v1/**', async (route) => {
        await route.abort('failed');
    });
    await page.route('**/api/v1/reflections**', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ items: [], nextCursor: null }),
        });
    });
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
    await expect(page.getByText(/Report this response/i)).toBeVisible();
    await expect(page.getByText(/AI-generated/i)).toHaveCount(0);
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

type ChatPayload = {
    target: {
        kind: string;
        checkinId?: string;
        previewId?: string;
        id?: string;
    };
    turns: Array<{ role: string; text: string }>;
};
function sseBody(events: unknown[]) {
    return events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('');
}
async function mockChat(
    page: Page,
    events: unknown[],
    capture?: (body: ChatPayload) => void,
) {
    await page.route('**/api/v1/ai/chat', async (route) => {
        capture?.(route.request().postDataJSON() as ChatPayload);
        await route.fulfill({
            status: 200,
            contentType: 'text/event-stream',
            body: sseBody(events),
        });
    });
}
async function mockOpening(page: Page) {
    await page.route('**/api/v1/ai/suggestions', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                status: 'ok',
                intro: 'A few gentle ideas for your week.',
                suggestions: [
                    'Take a short break outside.',
                    'Keep a steady bedtime.',
                ],
            }),
        });
    });
}

test('signed-in tester can send a follow-up from the Chat pill', async ({
    page,
}) => {
    test.slow();
    await seedSupabaseSession(page);
    await mockOpening(page);
    let sent: ChatPayload | null = null;
    await mockChat(
        page,
        [
            { type: 'delta', text: 'A short ' },
            { type: 'delta', text: 'walk might help.' },
            { type: 'done', status: 'ok' },
        ],
        (body) => {
            sent = body;
        },
    );
    const { url } = await createPreview(page);
    await page.goto(url);
    await expect(page.locator('[data-ai-suggestions]')).toBeVisible();
    const aiSection = page.getByRole('region', { name: 'AI features' });
    const heightBothOpen = (await aiSection.boundingBox())!.height;
    await expect(page.locator('[data-ai-suggestions]')).toBeVisible();
    await page.locator('[data-ai-chat-pill]').click();
    await expect(page.locator('[data-ai-chat]')).toBeVisible();
    // Opening chat auto-collapses Form & context while still allowing AI panel collapse.
    await expect(page.locator('[data-stat-row]')).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: 'Collapse AI panel' }),
    ).toBeEnabled();
    const heightAiOnly = (await aiSection.boundingBox())!.height;
    expect(heightAiOnly).toBeGreaterThan(heightBothOpen);

    await page
        .getByLabel('Message the AI')
        .fill('What else could help me rest?');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByText(/A short walk might help/)).toBeVisible();
    await expect(page.locator('[data-chat-bubble="assistant"]')).toHaveCount(2);
    await expect(page.locator('[data-chat-bubble="user"]')).toHaveCount(1);

    // Closing chat restores Form & context, and both panels can collapse together.
    await page.getByRole('button', { name: 'Close chat' }).click();
    await expect(page.locator('[data-stat-row]')).toHaveCount(7);
    for (const selector of [
        '[data-panel-toggle="form"]',
        '[data-panel-toggle="ai"]',
    ]) {
        const typography = await page.locator(selector).evaluate((node) => {
            const style = getComputedStyle(node);
            return {
                fontSize: parseFloat(style.fontSize),
                letterSpacing: parseFloat(style.letterSpacing) || 0,
            };
        });
        expect(Math.abs(typography.letterSpacing)).toBeLessThanOrEqual(
            typography.fontSize * 0.1,
        );
    }
    await page.getByRole('button', { name: 'Collapse AI panel' }).click();
    await expect(page.locator('[data-ai-suggestions]')).toHaveCount(0);
    const collapseForm = page.getByRole('button', {
        name: 'Collapse form and context',
    });
    await expect(collapseForm).toBeEnabled();
    await collapseForm.click();
    await expect(page.locator('[data-stat-row]')).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: 'Expand form and context' }),
    ).toHaveAttribute('aria-expanded', 'false');
    await expect(
        page.getByRole('button', { name: 'Expand AI panel' }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(sent).not.toBeNull();
    const payload = sent!;
    expect(payload.turns[0].role).toBe('assistant');
    expect(payload.turns.at(-1)).toEqual({
        role: 'user',
        text: 'What else could help me rest?',
    });
    expect(payload.target.kind).toBe('preview');
    expect(payload.target.checkinId).toBeTruthy();
    expect(payload.target.previewId).toBeTruthy();
    const json = JSON.stringify(payload.target);
    for (const forbidden of [
        'formName',
        'formDescription',
        'minorLikely',
        'dateOfBirth',
        'displayName',
        'email',
        'weight',
        'height',
    ])
        expect(json).not.toContain(forbidden);
});

test('a crisis follow-up shows the caring response in the chat', async ({
    page,
}) => {
    test.slow();
    await seedSupabaseSession(page);
    await mockOpening(page);
    await mockChat(page, [
        {
            type: 'delta',
            text: 'Please reach out to someone you trust or local emergency services.',
        },
        { type: 'done', status: 'fallback', reason: 'crisis' },
    ]);
    const { url } = await createPreview(page);
    await page.goto(url);
    await expect(page.locator('[data-ai-suggestions]')).toBeVisible();
    await page.locator('[data-ai-chat-pill]').click();
    await page.getByLabel('Message the AI').fill('I want to hurt myself');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(
        page.getByText(/reach out to someone you trust/i),
    ).toBeVisible();
});

test.describe('chat at 844x390', () => {
    test.use({ viewport: { width: 844, height: 390 } });
    test('the Chat pill and the open chat fit the result panel', async ({
        page,
    }) => {
        test.slow();
        await seedSupabaseSession(page);
        await mockOpening(page);
        await mockChat(page, [
            { type: 'delta', text: 'A short walk might help.' },
            { type: 'done', status: 'ok' },
        ]);
        const { url } = await createPreview(page);
        await page.goto(url);
        await expect(page.locator('[data-ai-chat-pill]')).toBeInViewport({
            ratio: 1,
        });
        await page.locator('[data-ai-chat-pill]').click();
        await expect(page.getByLabel('Message the AI')).toBeInViewport({
            ratio: 1,
        });
        const main = await page.locator('main').evaluate((node) => ({
            content: node.scrollHeight,
            height: node.clientHeight,
        }));
        expect(main.content).toBeLessThanOrEqual(main.height + 1);
    });
});

for (const failure of ['offline', 'partial'] as const) {
    test(`a ${failure} chat failure can retry the same turn`, async ({
        page,
    }) => {
        await seedSupabaseSession(page);
        await mockOpening(page);
        const sent: ChatPayload[] = [];
        await page.route('**/api/v1/ai/chat', async (route) => {
            sent.push(route.request().postDataJSON() as ChatPayload);
            if (sent.length === 1 && failure === 'offline') {
                await route.abort('failed');
                return;
            }
            await route.fulfill({
                status: 200,
                contentType: 'text/event-stream',
                body: sseBody(
                    sent.length === 1
                        ? [{ type: 'delta', text: 'Incomplete reply' }]
                        : [
                              { type: 'delta', text: 'A complete reply.' },
                              { type: 'done', status: 'ok' },
                          ],
                ),
            });
        });
        const { url } = await createPreview(page);
        await page.goto(url);
        await page.locator('[data-ai-chat-pill]').click();
        const input = page.getByLabel('Message the AI');
        await input.fill('How can I rest?');
        await page.getByRole('button', { name: 'Send message' }).click();
        await expect(page.getByRole('alert')).toBeVisible();
        await expect(input).toHaveValue('How can I rest?');
        await expect(page.getByText('Incomplete reply')).toHaveCount(0);
        await page.getByRole('button', { name: 'Send message' }).click();
        await expect(page.getByText('A complete reply.')).toBeVisible();
        expect(sent).toHaveLength(2);
        expect(sent[1]!.turns).toEqual(sent[0]!.turns);
        expect(sent[1]!.turns.map((turn) => turn.role)).toEqual([
            'assistant',
            'user',
        ]);
    });
}
