import { resolve } from 'node:path';
import { resolveMigrationsDir, runMigrationsFromUrl } from './db/migrate.ts';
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
const mode = process.env.MIRU_BACKEND_MODE === 'live' ? 'live' : 'demo';
const port = Number(process.env.PORT || process.env.DEMO_PORT || 5187);
const host =
    process.env.HOST ||
    (process.env.PORT || process.env.RENDER || process.env.K_SERVICE
        ? '0.0.0.0'
        : '127.0.0.1');
const trustProxy =
    process.env.MIRU_TRUST_PROXY === 'true' ||
    Boolean(process.env.RENDER) ||
    Boolean(process.env.K_SERVICE);
const clientDistDir = process.env.MIRU_CLIENT_DIST
    ? resolve(root, process.env.MIRU_CLIENT_DIST)
    : resolve(root, '../client/dist');

try {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (mode === 'live' && databaseUrl) {
        const migrationsDir = resolveMigrationsDir(root);
        const migrated = await runMigrationsFromUrl(databaseUrl, migrationsDir);
        if (migrated.baselineAdopted) {
            console.log('Miru DB: adopted existing schema.sql baseline.');
        }
        if (migrated.applied.length > 0) {
            console.log(
                `Miru DB: applied ${migrated.applied.length} migration(s): ${migrated.applied.join(', ')}`,
            );
        } else {
            console.log('Miru DB: schema is up to date.');
        }
    }

    const app = await createApp({
        root,
        trustProxy,
        clientDistDir,
        ...(process.env.DEMO_DATA_FILE
            ? { dataFile: resolve(root, process.env.DEMO_DATA_FILE) }
            : {}),
        ...(process.env.DEMO_SCENARIO === 'unavailable'
            ? { scenario: () => ({ error: 'UNAVAILABLE' as const }) }
            : {}),
    });
    await app.listen({ host, port });
    console.log(`Miru ${mode} API: http://${host}:${port}`);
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
