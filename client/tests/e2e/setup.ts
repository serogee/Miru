import { expect, type Locator, type Page } from '@playwright/test';

export async function acknowledgeProfile(page: Page) {
    const account = await (await page.request.get('/api/v1/account')).json();
    if (account.needsProfileSetup) {
        const response = await page.request.post('/api/v1/profile/skip', {
            data: { expectedRevision: account.profileRevision },
        });
        if (!response.ok())
            throw new Error(`Could not prepare profile: ${response.status()}`);
    }
}
export async function previewLogin(
    page: Page,
    mode: 'first' | 'returning' = 'first',
) {
    await page.request.get('/api/v1/account');
    const signed = await page.request.post('/api/v1/auth/preview', {
        data: { mode },
    });
    if (!signed.ok())
        throw new Error(`Could not open test account: ${signed.status()}`);
    await acknowledgeProfile(page);
}

export async function openAgeGatedCheckin(
    page: Page,
    url = '/checkin',
    ageYears = 16,
) {
    await page.goto(url);
    await expect(page.locator('[data-age-gate]')).toBeVisible();
    await page.getByLabel('How old are you? (in years)').fill(String(ageYears));
    await page
        .getByRole('button', { name: 'Start check-in', exact: true })
        .click();
    await expect(page.getByRole('radio')).toHaveCount(5);
}

export async function createPreview(
    page: Page,
    weekDate?: string,
    ageYears = 16,
) {
    const started = await page.request.post('/api/v1/checkins', {
        data: { weekDate, ageYears },
    });
    if (!started.ok())
        throw new Error(`Could not start check-in: ${started.status()}`);
    const session = await started.json();
    const submitted = await page.request.post(
        `/api/v1/checkins/${session.id}/submit`,
        {
            data: {
                answers: session.questions.map(
                    (q: { id: string; choices: { id: string }[] }) => ({
                        questionId: q.id,
                        choiceId: q.choices[2].id,
                    }),
                ),
                note: 'A quiet week.',
                expectedRevision: session.revision,
                idempotencyKey: `preview-${session.id}`,
            },
        },
    );
    if (!submitted.ok())
        throw new Error(`Could not calculate preview: ${submitted.status()}`);
    const preview = await submitted.json();
    return {
        session,
        preview,
        url: `/dashboard?session=${session.id}&preview=${preview.previewId}`,
    };
}

export async function selectOption(
    page: Page,
    control: Locator,
    option: { label?: string; index?: number },
) {
    if (await control.evaluate((el) => el.tagName === 'SELECT')) {
        await control.selectOption(option);
        return;
    }
    await control.click();
    const options = page.getByRole('listbox').getByRole('option');
    await (
        option.index !== undefined
            ? options.nth(option.index)
            : options.filter({ hasText: option.label! })
    ).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
}

export async function manualQuestions(page: Page) {
    const account = await (await page.request.get('/api/v1/account')).json();
    const saved = await page.request.put('/api/v1/preferences', {
        data: { ...account.preferences, autoAdvance: false },
    });
    if (!saved.ok())
        throw new Error(
            'Could not disable auto-move for a manual-navigation test.',
        );
}
