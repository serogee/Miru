import { defineConfig, devices } from '@playwright/test';

const apiPort = process.env.MIRU_TEST_API_PORT || '5187';
const clientPort = process.env.MIRU_TEST_CLIENT_PORT || '4173';

export default defineConfig({
    testDir: './tests/e2e',
    forbidOnly: true,
    workers: 1,
    retries: 0,
    timeout: 60_000,
    // Sign-in seeds sample weeks on the demo server and Supabase initializes
    // on every page load; allow a little longer for assertions.
    expect: { timeout: 15_000 },
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        actionTimeout: 30_000,
        baseURL: `http://127.0.0.1:${clientPort}`,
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
            command: 'npm --prefix ../server run start',
            url: `http://127.0.0.1:${apiPort}/health`,
            env: {
                DEMO_DATA_FILE: `../.local/e2e-state-${apiPort}.json`,
                DEMO_PORT: apiPort,
                MIRU_BACKEND_MODE: 'demo',
                AI_CONNECTOR: 'stub',
            },
            reuseExistingServer: false,
            timeout: 60_000,
        },
        {
            command: `npm run preview -- --host 127.0.0.1 --port ${clientPort} --strictPort`,
            url: `http://127.0.0.1:${clientPort}`,
            env: { MIRU_API_TARGET: `http://127.0.0.1:${apiPort}` },
            reuseExistingServer: false,
            timeout: 60_000,
        },
    ],
});
