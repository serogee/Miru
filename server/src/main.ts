import { resolve } from 'node:path';
import { createApp } from './server.ts';

// Optional server-only env file (AI key, Supabase URL/key). Missing file is OK.
try {
    process.loadEnvFile(
        resolve(process.env.DEMO_ROOT || process.cwd(), '.env'),
    );
} catch {
    // No .env file; environment variables may be provided by the shell.
}

const root = process.env.DEMO_ROOT || process.cwd();
const port = Number(process.env.DEMO_PORT || 5187);
try {
    const app = await createApp({
        root,
        ...(process.env.DEMO_DATA_FILE
            ? { dataFile: resolve(root, process.env.DEMO_DATA_FILE) }
            : {}),
        ...(process.env.DEMO_SCENARIO === 'unavailable'
            ? { scenario: () => ({ error: 'UNAVAILABLE' as const }) }
            : {}),
    });
    await app.listen({ host: '127.0.0.1', port });
    const mode = process.env.MIRU_BACKEND_MODE === 'live' ? 'live' : 'demo';
    console.log(`Miru ${mode} API: http://127.0.0.1:${port}`);
    const close = async () => {
        await app.close();
        process.exit(0);
    };
    process.on('SIGINT', close);
    process.on('SIGTERM', close);
} catch (error) {
    console.error(
        error instanceof Error
            ? error.message
            : 'The demo API could not start.',
    );
    process.exitCode = 1;
}
