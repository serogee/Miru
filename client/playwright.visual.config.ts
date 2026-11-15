import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
    ...base,
    testDir: './tests/visual',
    outputDir: './test-results-visual',
    reporter: [
        ['list'],
        ['html', { open: 'never', outputFolder: 'playwright-report-visual' }],
    ],
    timeout: 240_000,
    use: {
        ...base.use,
        baseURL: 'http://127.0.0.1:4182',
        trace: 'off',
        actionTimeout: 60_000,
    },
    webServer: {
        command: 'npm run preview -- --host 127.0.0.1 --port 4182 --strictPort',
        url: 'http://127.0.0.1:4182',
        reuseExistingServer: false,
        timeout: 60_000,
    },
    snapshotPathTemplate:
        '{testDir}/../../test-results-visual/reference/{projectName}/{testFileName}/{arg}{ext}',
});
