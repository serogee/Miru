import { expect, test } from '@playwright/test';

test('default auto-next saves one answer and help cancels pending navigation', async ({
    page,
}) => {
    await page.goto('/checkin');
    await expect(page.getByRole('switch', { name: 'Auto-next' })).toBeChecked();
    const reset = page.getByRole('button', { name: 'Reset', exact: true });
    await expect(reset).toHaveText('');
    await expect(reset.locator('svg')).toHaveCount(1);
    expect(
        await reset.evaluate((button) => ({
            border: getComputedStyle(button).borderTopWidth,
            background: getComputedStyle(button).backgroundColor,
        })),
    ).toEqual({ border: '0px', background: 'rgba(0, 0, 0, 0)' });
    expect(
        await page
            .getByRole('button', { name: 'Exit', exact: true })
            .evaluate((button) =>
                button.firstElementChild?.tagName.toLowerCase(),
            ),
    ).toBe('svg');
    await page.getByRole('radio', { name: 'Sometimes', exact: true }).check();
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    const shade = await page
        .locator('[data-question-progress][data-answered="true"]')
        .first()
        .evaluate((segment) => {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 1;
            const context = canvas.getContext('2d')!;
            context.fillStyle = getComputedStyle(segment).backgroundColor;
            context.fillRect(0, 0, 1, 1);
            const brightness = () =>
                [...context.getImageData(0, 0, 1, 1).data]
                    .slice(0, 3)
                    .reduce((sum, value) => sum + value, 0);
            const original = brightness();
            context.fillStyle = getComputedStyle(
                segment,
                '::after',
            ).backgroundColor;
            context.fillRect(0, 0, 1, 1);
            return { original, completed: brightness() };
        });
    expect(shade.completed).toBeGreaterThan(shade.original * 1.25);
    const help = page.getByRole('button', {
        name: 'About this question',
        exact: true,
    });
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.getByRole('radio', { name: 'Never', exact: true }).check();
    await expect(page.locator('[data-autonext-progress="choice"]')).toHaveCount(
        1,
    );
    await expect(page.locator('[data-autonext-progress="next"]')).toHaveCount(
        1,
    );
    await help.click();
    await expect(page.locator('[data-autonext-progress]')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toContainText('drowsy');
    await expect(page.getByRole('dialog').getByRole('button')).toHaveCount(1);
    await page
        .getByRole('button', { name: 'Close dialog', exact: true })
        .click();
    await expect(help).toBeFocused();
    await page.clock.fastForward(400);
    await page.clock.resume();
    const id = new URL(page.url()).searchParams.get('session');
    await expect
        .poll(
            async () =>
                (
                    await (
                        await page.request.get('/api/v1/checkins/' + id)
                    ).json()
                ).answers.length,
        )
        .toBe(2);
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    await page.getByRole('switch', { name: 'Auto-next' }).uncheck();
    await expect
        .poll(
            async () =>
                (await (await page.request.get('/api/v1/account')).json())
                    .preferences.autoAdvance,
        )
        .toBe(false);
    await page.reload();
    await expect(
        page.getByRole('switch', { name: 'Auto-next' }),
    ).not.toBeChecked();
    await expect(
        page.getByText('Question 3 of 28', { exact: true }),
    ).toBeVisible();
    await page.getByRole('radio', { name: 'Rarely', exact: true }).check();
    await expect
        .poll(
            async () =>
                (
                    await (
                        await page.request.get('/api/v1/checkins/' + id)
                    ).json()
                ).answers.length,
        )
        .toBe(3);
    await expect(
        page.getByText('Question 3 of 28', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(
        page.getByText('Question 4 of 28', { exact: true }),
    ).toBeVisible();
    await page.locator('[data-question-progress]').nth(9).click();
    await expect(
        page.getByText('Question 10 of 28', { exact: true }),
    ).toBeVisible();
    await expect(
        page.locator('[data-question-progress]').nth(9),
    ).toHaveAttribute('aria-current', 'step');
});

test('a slow answer save can have auto-next disabled and a failed save can retry', async ({
    page,
}) => {
    await page.goto('/checkin');
    await expect(page.getByRole('radio')).toHaveCount(5);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
        release = resolve;
    });
    await page.route('**/draft', async (route) => {
        await gate;
        await route.continue();
    });
    await page.getByRole('radio').nth(1).check();
    await expect(
        page.getByRole('button', { name: 'Saving…', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('radio').first()).toBeDisabled();
    await expect(page.locator('[data-choice-dimmed="true"]')).toHaveCount(4);
    await page.getByRole('switch', { name: 'Auto-next' }).uncheck();
    release();
    await expect(
        page.getByRole('button', { name: 'Next', exact: true }),
    ).toBeEnabled();
    await expect(
        page.getByText('Question 1 of 28', { exact: true }),
    ).toBeVisible();
    await page.unroute('**/draft');
    await page.route('**/draft', (route) =>
        route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({
                error: {
                    code: 'UNAVAILABLE',
                    message: 'Please retry this save.',
                    retryable: true,
                },
            }),
        }),
    );
    await page.getByRole('radio').nth(2).check();
    await expect(page.getByRole('dialog')).toContainText(
        'Please retry this save.',
    );
    await expect(page.getByRole('radio').nth(2)).toBeChecked();
    await page.unroute('**/draft');
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
});

test('final answer with auto-next prompts to proceed and submission occurs once', async ({
    page,
}) => {
    const session = await (
        await page.request.post('/api/v1/checkins', { data: {} })
    ).json();
    await page.request.put('/api/v1/checkins/' + session.id + '/draft', {
        data: {
            answers: session.questions
                .slice(0, 27)
                .map((q: { id: string }) => ({
                    questionId: q.id,
                    choiceId: 'sometimes',
                })),
            note: '',
            expectedRevision: session.revision,
        },
    });
    await page.goto('/checkin?session=' + session.id);
    await expect(
        page.getByText('Question 28 of 28', { exact: true }),
    ).toBeVisible();
    let submits = 0;
    page.on('request', (r) => {
        if (r.url().endsWith('/submit')) submits++;
    });
    await page.getByRole('button', { name: 'Not sure', exact: true }).click();
    await expect
        .poll(
            async () =>
                (
                    await (
                        await page.request.get('/api/v1/checkins/' + session.id)
                    ).json()
                ).answers.length,
        )
        .toBe(28);
    const finishDialog = page.getByRole('dialog', {
        name: 'Ready to finish your check-in?',
    });
    await expect(finishDialog).toBeVisible();
    expect(submits).toBe(0);
    await finishDialog
        .getByRole('button', { name: 'Stay and review', exact: true })
        .click();
    await expect(finishDialog).toHaveCount(0);
    expect(submits).toBe(0);

    // Turning Auto-next off keeps the final answer without reopening the prompt.
    await page.getByRole('switch', { name: 'Auto-next' }).uncheck();
    await page.getByRole('radio', { name: 'Sometimes', exact: true }).check();
    await expect
        .poll(
            async () =>
                (
                    await (
                        await page.request.get('/api/v1/checkins/' + session.id)
                    ).json()
                ).answers.find(
                    (a: { questionId: string }) =>
                        a.questionId === session.questions[27].id,
                )?.choiceId,
        )
        .toBe('sometimes');
    await expect(finishDialog).toHaveCount(0);
    expect(submits).toBe(0);

    // Turning Auto-next back on prompts again on the next final choice and submits once.
    await page.getByRole('switch', { name: 'Auto-next' }).check();
    await page.getByRole('radio', { name: 'Often', exact: true }).check();
    await expect(finishDialog).toBeVisible();
    expect(submits).toBe(0);
    await finishDialog
        .getByRole('button', { name: 'Finish check-in', exact: true })
        .click();
    await expect(page).toHaveURL(/dashboard.*preview=/);
    expect(submits).toBe(1);
});

test('reset cancels a pending selection without clearing the preference', async ({
    page,
}) => {
    await page.goto('/checkin');
    await expect(page.getByRole('radio')).toHaveCount(5);
    await page.getByRole('radio').nth(2).check();
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    const actionAlignment = await page
        .getByRole('dialog')
        .locator('[data-dialog-actions]')
        .evaluate((row) => ({
            right: row.getBoundingClientRect().right,
            lastRight: row
                .querySelector('button:last-child')!
                .getBoundingClientRect().right,
        }));
    expect(actionAlignment.lastRight).toBeCloseTo(actionAlignment.right, 1);
    await page
        .getByRole('button', { name: 'Clear draft answers', exact: true })
        .click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(
        page.getByRole('button', { name: 'Next', exact: true }),
    ).toBeEnabled();
    await expect(page.getByRole('switch', { name: 'Auto-next' })).toBeChecked();
    await page.reload();
    await expect(
        page.getByText('Question 1 of 28', { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('radio').nth(2)).not.toBeChecked();
});

test('rapid choices save the latest answer and enabling auto-next affects future selections', async ({
    page,
}) => {
    await page.goto('/checkin');
    await expect(page.getByRole('radio')).toHaveCount(5);
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.getByRole('radio').nth(0).check();
    await page.getByRole('radio').nth(4).check();
    await page.clock.fastForward(400);
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    const id = new URL(page.url()).searchParams.get('session');
    const saved = await (
        await page.request.get('/api/v1/checkins/' + id)
    ).json();
    expect(saved.answers).toEqual([
        { questionId: 'rest-01', choiceId: 'always' },
    ]);
    await page.getByRole('switch', { name: 'Auto-next' }).uncheck();
    await expect(page.getByRole('switch', { name: 'Auto-next' })).toBeEnabled();
    await page.getByRole('radio').nth(2).check();
    await page.getByRole('switch', { name: 'Auto-next' }).check();
    await page.clock.fastForward(400);
    await expect
        .poll(
            async () =>
                (
                    await (
                        await page.request.get('/api/v1/checkins/' + id)
                    ).json()
                ).answers.length,
        )
        .toBe(2);
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    await page.getByRole('radio').nth(3).focus();
    await page.keyboard.press('Space');
    await page.clock.fastForward(400);
    await expect(
        page.getByText('Question 3 of 28', { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('Next leaves skips blank, Finish blocks missing required items, and optional skips become Not sure', async ({
    page,
}) => {
    await page.goto('/checkin');
    await expect(page.getByRole('radio')).toHaveCount(5);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(
        page.getByText('Question 2 of 28', { exact: true }),
    ).toBeVisible();
    const id = new URL(page.url()).searchParams.get('session');
    let draft = await (await page.request.get('/api/v1/checkins/' + id)).json();
    expect(draft.answers).toEqual([]);
    await page
        .getByRole('navigation', { name: 'Check-in categories' })
        .getByRole('button', { name: /Access/ })
        .click();
    await expect(
        page.getByText('Question 25 of 28', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Not sure', exact: true }).click();
    await expect(
        page.getByText('Question 26 of 28', { exact: true }),
    ).toBeVisible();
    draft = await (await page.request.get('/api/v1/checkins/' + id)).json();
    expect(draft.answers).toEqual([
        { questionId: 'access-01', choiceId: 'not-sure' },
    ]);
    for (let number = 26; number < 28; number++) {
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        await expect(
            page.getByText(`Question ${number + 1} of 28`, { exact: true }),
        ).toBeVisible();
    }
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await expect(
        page.getByText('Question 1 of 28', { exact: true }),
    ).toBeVisible();
    await expect(
        page.getByText('Answer every required question before finishing.'),
    ).toBeVisible();

    const latest = await (
        await page.request.get('/api/v1/checkins/' + id)
    ).json();
    const coreAnswers = latest.questions
        .slice(0, 16)
        .map((q: { id: string }) => ({
            questionId: q.id,
            choiceId: 'sometimes',
        }));
    const put = await page.request.put('/api/v1/checkins/' + id + '/draft', {
        data: {
            answers: [
                ...coreAnswers,
                { questionId: 'access-01', choiceId: 'not-sure' },
            ],
            note: '',
            expectedRevision: latest.revision,
        },
    });
    expect(put.ok()).toBe(true);
    await page.reload();
    await expect(
        page.getByText('Question 17 of 28', { exact: true }),
    ).toBeVisible();
    await page.locator('[data-question-progress]').nth(27).click();
    await expect(
        page.getByText('Question 28 of 28', { exact: true }),
    ).toBeVisible();
    await expect(
        page.getByText(
            'Skipped questions will be recorded as Not sure when you finish.',
        ),
    ).toBeVisible();
    const submission = page.waitForRequest((request) =>
        request.url().endsWith('/submit'),
    );
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    expect((await submission).postDataJSON().answers).toEqual([
        ...coreAnswers,
        ...draft.questions.slice(16).map((q: { id: string }) => ({
            questionId: q.id,
            choiceId: 'not-sure',
        })),
    ]);
    await expect(page).toHaveURL(/dashboard.*preview=/);
});

test('manual Next queues behind an active autosave and advances once', async ({
    page,
}) => {
    await page.goto('/checkin');
    await expect(page.getByRole('radio')).toHaveCount(5);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
        release = resolve;
    });
    let held = false;
    await page.route('**/draft', async (route) => {
        if (!held) {
            held = true;
            await gate;
        }
        await route.continue();
    });
    try {
        await page.getByRole('radio').nth(2).check();
        const saving = page.getByRole('button', {
            name: 'Saving…',
            exact: true,
        });
        await expect(saving).toBeVisible();
        await saving.click();
        release();
        await expect(
            page.getByText('Question 2 of 28', { exact: true }),
        ).toBeVisible();
        const id = new URL(page.url()).searchParams.get('session');
        const saved = await (
            await page.request.get(`/api/v1/checkins/${id}`)
        ).json();
        expect(saved.answers).toEqual([
            { questionId: 'rest-01', choiceId: 'sometimes' },
        ]);
        await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    } finally {
        release();
    }
});
