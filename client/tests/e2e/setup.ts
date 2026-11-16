import type { Page } from '@playwright/test';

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
