import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: './tests/e2e',
    forbidOnly: true,
    workers: 1,
    retries: 0,
    timeout: 30_000,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        actionTimeout: 30_000,
        baseURL: 'http://127.0.0.1:4173',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
        { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
        { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    ],
    webServer: [
        {
            command: 'npm --prefix ../demo-server run start',
            url: 'http://127.0.0.1:5187/health',
            env: { DEMO_DATA_FILE: '../.local/e2e-state.json' },
            reuseExistingServer: false,
            timeout: 60_000,
        },
        {
            command:
                'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
            url: 'http://127.0.0.1:4173',
            reuseExistingServer: false,
            timeout: 60_000,
        },
    ],
});
