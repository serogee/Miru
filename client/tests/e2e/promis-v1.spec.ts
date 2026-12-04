import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createPreview, manualQuestions, previewLogin } from './setup';

test('age gate rejects under-13 and routes 16 to Pediatric and 24 to Adult PROMIS forms', async ({
    page,
}) => {
    await manualQuestions(page);
    await page.goto('/checkin');
    await expect(page.locator('[data-age-gate]')).toBeVisible();

    // Under-13 is blocked with an age notice.
    await page.getByLabel('How old are you? (in years)').fill('12');
    await page
        .getByRole('button', { name: 'Start check-in', exact: true })
        .click();
    await expect(
        page.getByText(
            'Miru check-ins are currently designed for ages 13 and up.',
        ),
    ).toBeVisible();
    await expect(page.locator('[data-age-gate]')).toBeVisible();

    // Age 16 routes to Pediatric PROMIS 4a with PHO citation link.
    await page.getByLabel('How old are you? (in years)').fill('16');
    await page
        .getByRole('button', { name: 'Start check-in', exact: true })
        .click();
    await expect(
        page.getByRole('heading', {
            level: 1,
            name: 'I was sleepy during the daytime',
        }),
    ).toBeVisible();
    const pedCitation = page.locator('[data-question-citation]');
    await expect(pedCitation).toContainText(
        'PROMIS Pediatric Short Form v1.0 – Sleep-Related Impairment 4a',
    );
    await expect(pedCitation.getByRole('link')).toHaveAttribute(
        'href',
        '/references?release=miru-weekly-v1-pediatric#promis-ped-sri-4a',
    );

    // Age 24 in a fresh guest session routes to Adult PROMIS 4a including dual Fatigue stems.
    await page.context().clearCookies();
    await manualQuestions(page);
    await page.goto('/checkin');
    await expect(page.locator('[data-age-gate]')).toBeVisible();
    await page.getByLabel('How old are you? (in years)').fill('24');
    await page
        .getByRole('button', { name: 'Start check-in', exact: true })
        .click();
    await expect(page.getByRole('radio')).toHaveCount(5);
    const adultId = new URL(page.url()).searchParams.get('session');
    const adultSession = await (
        await page.request.get(`/api/v1/checkins/${adultId}`)
    ).json();
    expect(adultSession.releaseId).toBe('miru-weekly-v1-adult');
    await expect(page.locator('[data-question-citation]')).toContainText(
        'PROMIS Short Form v1.0 – Sleep-Related Impairment 4a',
    );
    // Energy Q13 uses "During the past 7 days…" and Q15 uses "In the past 7 days…".
    await page.locator('[data-question-progress]').nth(12).click();
    await expect(page.getByText('During the past 7 days…')).toBeVisible();
    await page.locator('[data-question-progress]').nth(14).click();
    await expect(page.getByText('In the past 7 days…')).toBeVisible();
});

test('signed-in user with saved DOB bypasses the age gate automatically', async ({
    page,
}) => {
    await previewLogin(page);
    const profileRes = await page.request.get('/api/v1/profile');
    const { profile, revision } = await profileRes.json();
    const updated = await page.request.put('/api/v1/profile', {
        data: {
            profile: {
                ...profile,
                dateOfBirth: '1995-05-15',
            },
            expectedRevision: revision,
        },
    });
    expect(updated.ok()).toBe(true);

    await page.goto('/checkin');
    await expect(page.locator('[data-age-gate]')).toHaveCount(0);
    await expect(
        page.getByText('Question 1 of 28', { exact: true }),
    ).toBeVisible();
    const id = new URL(page.url()).searchParams.get('session');
    const session = await (
        await page.request.get(`/api/v1/checkins/${id}`)
    ).json();
    expect(session.releaseId).toBe('miru-weekly-v1-adult');
});

test('T-score overview hides clinical bands while Result Details and .txt export surface SE and official bands', async ({
    page,
}) => {
    const { url } = await createPreview(page, 24);
    await page.goto(url);

    const overview = page.getByRole('region', {
        name: 'Overview statistics',
        exact: true,
    });
    await expect(overview).toBeVisible();
    await expect(overview).toContainText(/T \d+/);
    await expect(overview).not.toContainText('%');
    for (const band of [
        'Within normal limits',
        'Mild',
        'Moderate',
        'Severe',
        'Very high',
    ]) {
        await expect(overview).not.toContainText(band);
    }

    // Result Details reveals ± SE and official HealthMeasures normBand.
    await page
        .getByRole('button', { name: 'About this result', exact: true })
        .click();
    const details = page.getByRole('dialog');
    await expect(details).toContainText(/±\s*\d+/);
    await expect(details).toContainText(
        /Within normal limits|Mild|Moderate|Severe/,
    );
    await page.keyboard.press('Escape');

    // Plain-text export prints rounded T-scores, SE, and official normBand without bare letters or Unresolved.
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download export' }).click();
    const download = await downloadPromise;
    const txt = await readFile((await download.path())!, 'utf8');
    expect(txt).toMatch(
        /Rest: T \d+ \(SE \d+, (Within normal limits|Mild|Moderate|Severe)\) \(4\/4\)/,
    );
    expect(txt).toMatch(
        /Energy: T \d+ \(SE \d+, (Within normal limits|Mild|Moderate|Severe)\) \(4\/4\)/,
    );
    expect(txt).not.toContain('Rest: Unresolved');
    expect(txt).not.toMatch(/\(SE \d+, [A-Z]\)/);
});

test('references page shows paired pediatric and adult PROMIS releases, official vs Miru choices, and attribution', async ({
    page,
}) => {
    await page.goto('/references');
    await expect(page.locator('[data-placeholder-notice]')).toHaveCount(0);
    await expect(
        page.locator('[data-reference-group="miru-weekly-v1-pediatric"]'),
    ).toBeVisible();
    await expect(
        page.locator('[data-reference-group="miru-weekly-v1-adult"]'),
    ).toBeVisible();
    const boundary = page.locator('[data-methodology-boundary]');
    await expect(boundary).toContainText('Official PROMIS / HealthMeasures');
    await expect(boundary).toContainText('Miru’s own design choices (and why)');
    await expect(boundary).toContainText('T 55 / T 45 Mimu letter split');
    await expect(boundary).toContainText('4-point likely-shift cutoff');
    await expect(boundary).toContainText('7-day comparison rule');
    await expect(page.locator('[data-permission-note]')).toContainText(
        'non-commercial use, including academic demonstration',
    );
    await expect(
        page.getByRole('link', { name: /HealthMeasures Measure Library/ }),
    ).toHaveAttribute(
        'href',
        'https://healthmeasures.net/select-measures/measure-library/',
    );
});
