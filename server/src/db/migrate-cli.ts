import { resolve } from 'node:path';
import { resolveMigrationsDir, runMigrationsFromUrl } from './migrate.ts';

try {
    process.loadEnvFile(
        resolve(process.env.DEMO_ROOT || process.cwd(), '.env'),
    );
} catch {
    // No local .env file; rely on shell environment variables.
}

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
    console.error(
        'DATABASE_URL is required to run migrations (use your Supabase Session Pooler URI on IPv4 hosts like Cloud Run).',
    );
    process.exit(1);
}

const root = process.env.DEMO_ROOT || process.cwd();
const migrationsDir = resolveMigrationsDir(root);
const result = await runMigrationsFromUrl(databaseUrl, migrationsDir);

if (result.baselineAdopted) {
    console.log('Adopted existing schema.sql baseline migration.');
}
if (result.applied.length === 0) {
    console.log('Database schema is up to date.');
} else {
    console.log(
        `Applied ${result.applied.length} migration(s): ${result.applied.join(', ')}`,
    );
}
