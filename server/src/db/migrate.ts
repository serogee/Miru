import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Client } from 'pg';

export const MIGRATION_LOCK_KEY = 6_472_801;

export type MigrationDefinition = {
    version: string;
    filename: string;
};

/**
 * Explicit ordered registry of immutable SQL migrations under supabase/migrations/.
 * Never edit an applied migration; append new timestamped files here.
 */
export const MIGRATIONS: readonly MigrationDefinition[] = [
    {
        version: '20261115000000',
        filename: '20261115000000_baseline.sql',
    },
    {
        version: '20261127000000',
        filename: '20261127000000_restrict_weekly_checkins_writes.sql',
    },
    {
        version: '20261127010000',
        filename: '20261127010000_create_checkin_sessions.sql',
    },
    {
        version: '20261128000000',
        filename: '20261128000000_add_body_proportion.sql',
    },
    {
        version: '20261201000000',
        filename: '20261201000000_add_theme.sql',
    },
    {
        version: '20261205000000',
        filename: '20261205000000_destructive_reset_daily_entry_date.sql',
    },
    {
        version: '20261205010000',
        filename: '20261205010000_add_weekly_checkins_revision.sql',
    },
    {
        version: '20261205020000',
        filename: '20261205020000_add_system_theme.sql',
    },
    {
        version: '20261206000000',
        filename: '20261206000000_add_dew_and_wardrobe.sql',
    },
    {
        version: '20261207000000',
        filename: '20261207000000_add_user_badges.sql',
    },
    {
        version: '20261208000000',
        filename: '20261208000000_add_checkin_reminder.sql',
    },
    {
        version: '20261209000000',
        filename: '20261209000000_restrict_retention_deletes.sql',
    },
    {
        version: '20261210000000',
        filename: '20261210000000_add_mixed_theme.sql',
    },
    {
        version: '20261211000000',
        filename: '20261211000000_add_pulse_opt_in.sql',
    },
] as const;

export const BASELINE_VERSION = MIGRATIONS[0]!.version;

export interface SqlClient {
    query<T extends Record<string, unknown> = Record<string, unknown>>(
        sql: string,
        params?: unknown[],
    ): Promise<{ rows: T[] }>;
}

export type MigrationResult = {
    applied: string[];
    baselineAdopted: boolean;
    alreadyCurrent: boolean;
};

export function resolveMigrationsDir(root: string): string {
    const candidates = [
        resolve(root, '../supabase/migrations'),
        resolve(root, 'supabase/migrations'),
    ];
    for (const dir of candidates) {
        if (existsSync(dir)) return dir;
    }
    throw new Error(
        `Could not locate supabase/migrations from ${root}. Checked: ${candidates.join(', ')}`,
    );
}

export function shouldUseSsl(databaseUrl: string): boolean {
    try {
        const parsed = new URL(databaseUrl);
        if (parsed.searchParams.get('sslmode') === 'disable') return false;
        const host = parsed.hostname.toLowerCase();
        if (host === 'localhost' || host === '127.0.0.1' || host === '::1')
            return false;
        return true;
    } catch {
        return false;
    }
}

/**
 * Execute all unapplied SQL migrations inside per-migration transactions
 * guarded by a Postgres session advisory lock.
 *
 * Tracking lives in a private `miru_internal.schema_migrations` table so
 * Supabase's `anon` and `authenticated` PostgREST roles cannot access it.
 */
export async function runMigrations(
    client: SqlClient,
    options: {
        migrationsDir: string;
        migrations?: readonly MigrationDefinition[];
        readSql?: (filepath: string) => Promise<string>;
    },
): Promise<MigrationResult> {
    const migrations = options.migrations ?? MIGRATIONS;
    const readSql =
        options.readSql ?? ((filepath: string) => readFile(filepath, 'utf8'));
    if (migrations.length === 0) {
        return { applied: [], baselineAdopted: false, alreadyCurrent: true };
    }
    const newestKnown = migrations.at(-1)!.version;
    const baseline = migrations[0]!;

    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    try {
        await client.query('CREATE SCHEMA IF NOT EXISTS miru_internal');
        await client.query(`
            CREATE TABLE IF NOT EXISTS miru_internal.schema_migrations (
                version TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        `);

        const { rows } = await client.query<{ version: string }>(
            'SELECT version FROM miru_internal.schema_migrations ORDER BY version ASC',
        );
        const appliedVersions = new Set(rows.map((row) => row.version));

        for (const version of appliedVersions) {
            if (version > newestKnown) {
                throw new Error(
                    `The database is newer than this server (found migration ${version}, newest known is ${newestKnown}). Deploy a newer server.`,
                );
            }
        }

        // If this Supabase database was created from supabase/schema.sql before
        // the migration table existed, adopt the baseline (or every migration
        // up to schema.sql's embedded schema_baseline marker when present).
        let baselineAdopted = false;
        if (appliedVersions.size === 0) {
            const check = await client.query<{ existing: string | null }>(
                "SELECT to_regclass('public.profiles') AS existing",
            );
            if (check.rows[0]?.existing) {
                let adoptUpTo = baseline.version;
                const markerTable = await client.query<{
                    existing: string | null;
                }>(
                    "SELECT to_regclass('miru_internal.schema_baseline') AS existing",
                );
                if (markerTable.rows[0]?.existing) {
                    const marker = await client.query<{
                        version: string | null;
                    }>(
                        'SELECT max(version) AS version FROM miru_internal.schema_baseline',
                    );
                    const markedVersion = marker.rows[0]?.version;
                    if (markedVersion) {
                        if (markedVersion > newestKnown) {
                            throw new Error(
                                `The database is newer than this server (found schema baseline ${markedVersion}, newest known is ${newestKnown}). Deploy a newer server.`,
                            );
                        }
                        adoptUpTo = markedVersion;
                    }
                }
                const toAdopt = migrations.filter(
                    (migration) => migration.version <= adoptUpTo,
                );
                await client.query('BEGIN');
                try {
                    for (const migration of toAdopt) {
                        await client.query(
                            'INSERT INTO miru_internal.schema_migrations (version, filename) VALUES ($1, $2)',
                            [migration.version, migration.filename],
                        );
                    }
                    await client.query('COMMIT');
                } catch (error) {
                    await client.query('ROLLBACK');
                    throw error;
                }
                for (const migration of toAdopt) {
                    appliedVersions.add(migration.version);
                }
                baselineAdopted = true;
            }
        }

        const newlyApplied: string[] = [];
        for (const migration of migrations) {
            if (appliedVersions.has(migration.version)) continue;
            const sql = await readSql(
                join(options.migrationsDir, migration.filename),
            );
            await client.query('BEGIN');
            try {
                await client.query(sql);
                await client.query(
                    'INSERT INTO miru_internal.schema_migrations (version, filename) VALUES ($1, $2)',
                    [migration.version, migration.filename],
                );
                await client.query('COMMIT');
                newlyApplied.push(migration.filename);
            } catch (error) {
                await client.query('ROLLBACK');
                throw error;
            }
        }

        return {
            applied: newlyApplied,
            baselineAdopted,
            alreadyCurrent: newlyApplied.length === 0,
        };
    } finally {
        try {
            await client.query('SELECT pg_advisory_unlock($1)', [
                MIGRATION_LOCK_KEY,
            ]);
        } catch {
            // Connection may already be closed after a transport error; Postgres
            // automatically releases session advisory locks on disconnect.
        }
    }
}

/**
 * Connect to Postgres, run all pending migrations, and close the connection
 * immediately so the HTTP server holds zero idle database connections.
 */
export async function runMigrationsFromUrl(
    databaseUrl: string,
    migrationsDir: string,
): Promise<MigrationResult> {
    const client = new Client({
        connectionString: databaseUrl,
        ssl: shouldUseSsl(databaseUrl)
            ? { rejectUnauthorized: false }
            : undefined,
        connectionTimeoutMillis: 15_000,
    });
    await client.connect();
    try {
        return await runMigrations(client, { migrationsDir });
    } finally {
        await client.end().catch(() => {});
    }
}
