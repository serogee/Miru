import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
    BASELINE_VERSION,
    MIGRATION_LOCK_KEY,
    MIGRATIONS,
    resolveMigrationsDir,
    runMigrations,
    shouldUseSsl,
    type SqlClient,
} from '../src/db/migrate.ts';

type RecordedQuery = { sql: string; params?: unknown[] };

function createMockSqlClient(options?: {
    initialApplied?: string[];
    existingProfilesTable?: boolean;
    schemaBaselineVersion?: string | null;
    failOnSqlContaining?: string;
}) {
    const queries: RecordedQuery[] = [];
    const committed = new Set<string>(options?.initialApplied ?? []);
    let staged: Set<string> | null = null;
    let locked = false;
    let unlocked = false;

    const client: SqlClient = {
        async query<T extends Record<string, unknown>>(
            sql: string,
            params?: unknown[],
        ) {
            queries.push({ sql: sql.trim(), params });
            const trimmed = sql.trim();

            if (trimmed === 'SELECT pg_advisory_lock($1)') {
                locked = true;
                return { rows: [] as T[] };
            }
            if (trimmed === 'SELECT pg_advisory_unlock($1)') {
                unlocked = true;
                return { rows: [] as T[] };
            }
            if (trimmed === 'BEGIN') {
                staged = new Set(committed);
                return { rows: [] as T[] };
            }
            if (trimmed === 'COMMIT') {
                if (staged) {
                    committed.clear();
                    for (const v of staged) committed.add(v);
                }
                staged = null;
                return { rows: [] as T[] };
            }
            if (trimmed === 'ROLLBACK') {
                staged = null;
                return { rows: [] as T[] };
            }
            if (
                trimmed.startsWith(
                    'SELECT version FROM miru_internal.schema_migrations',
                )
            ) {
                return {
                    rows: [...committed]
                        .sort()
                        .map((version) => ({ version }) as unknown as T),
                };
            }
            if (trimmed.includes("to_regclass('public.profiles')")) {
                return {
                    rows: [
                        {
                            existing: options?.existingProfilesTable
                                ? 'profiles'
                                : null,
                        } as unknown as T,
                    ],
                };
            }
            if (
                trimmed.includes("to_regclass('miru_internal.schema_baseline')")
            ) {
                return {
                    rows: [
                        {
                            existing: options?.schemaBaselineVersion
                                ? 'miru_internal.schema_baseline'
                                : null,
                        } as unknown as T,
                    ],
                };
            }
            if (
                trimmed.startsWith(
                    'SELECT max(version) AS version FROM miru_internal.schema_baseline',
                )
            ) {
                return {
                    rows: [
                        {
                            version: options?.schemaBaselineVersion ?? null,
                        } as unknown as T,
                    ],
                };
            }
            if (
                trimmed.startsWith(
                    'INSERT INTO miru_internal.schema_migrations',
                )
            ) {
                const version = String(params?.[0]);
                (staged ?? committed).add(version);
                return { rows: [] as T[] };
            }
            if (
                options?.failOnSqlContaining &&
                trimmed.includes(options.failOnSqlContaining)
            ) {
                throw new Error('simulated DDL syntax failure');
            }
            return { rows: [] as T[] };
        },
    };

    return {
        client,
        queries,
        committed,
        isLocked: () => locked,
        isUnlocked: () => unlocked,
    };
}

const serverRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

test('every registered migration file exists under supabase/migrations in ascending version order', () => {
    const dir = resolveMigrationsDir(serverRoot);
    assert.ok(MIGRATIONS.length >= 3);
    for (let i = 0; i < MIGRATIONS.length; i++) {
        const entry = MIGRATIONS[i]!;
        assert.ok(
            existsSync(join(dir, entry.filename)),
            `missing ${entry.filename}`,
        );
        assert.ok(entry.filename.startsWith(`${entry.version}_`));
        if (i > 0) {
            assert.ok(
                entry.version > MIGRATIONS[i - 1]!.version,
                'migrations must be strictly ordered',
            );
        }
    }
});

test('every SQL file under supabase/migrations is registered in MIGRATIONS', () => {
    const dir = resolveMigrationsDir(serverRoot);
    const registered = new Set(MIGRATIONS.map((m) => m.filename));
    const unregistered = readdirSync(dir)
        .filter((name) => name.endsWith('.sql'))
        .filter((name) => !registered.has(name));
    assert.deepEqual(
        unregistered,
        [],
        `register these migrations in server/src/db/migrate.ts: ${unregistered.join(', ')}`,
    );
});

test('fresh database applies all migrations in per-migration transactions with advisory lock', async () => {
    const mock = createMockSqlClient();
    const dir = resolveMigrationsDir(serverRoot);
    const result = await runMigrations(mock.client, { migrationsDir: dir });

    assert.equal(result.baselineAdopted, false);
    assert.equal(result.alreadyCurrent, false);
    assert.deepEqual(
        result.applied,
        MIGRATIONS.map((m) => m.filename),
    );
    assert.equal(mock.isLocked(), true);
    assert.equal(mock.isUnlocked(), true);
    assert.deepEqual(
        [...mock.committed].sort(),
        MIGRATIONS.map((m) => m.version),
    );
    assert.deepEqual(mock.queries[0], {
        sql: 'SELECT pg_advisory_lock($1)',
        params: [MIGRATION_LOCK_KEY],
    });
    assert.deepEqual(mock.queries.at(-1), {
        sql: 'SELECT pg_advisory_unlock($1)',
        params: [MIGRATION_LOCK_KEY],
    });

    // Running a second time is a no-op.
    const second = await runMigrations(mock.client, { migrationsDir: dir });
    assert.equal(second.alreadyCurrent, true);
    assert.deepEqual(second.applied, []);
});

test('existing schema.sql database adopts baseline and applies only newer migrations', async () => {
    const mock = createMockSqlClient({ existingProfilesTable: true });
    const dir = resolveMigrationsDir(serverRoot);
    const result = await runMigrations(mock.client, { migrationsDir: dir });

    assert.equal(result.baselineAdopted, true);
    assert.deepEqual(
        result.applied,
        MIGRATIONS.slice(1).map((m) => m.filename),
    );
    assert.ok(mock.committed.has(BASELINE_VERSION));
    assert.equal(mock.isUnlocked(), true);
});

test('versioned schema.sql baseline adopts every migration up to its marker and stays in sync with MIGRATIONS', async () => {
    const schemaSql = readFileSync(
        join(serverRoot, '../supabase/schema.sql'),
        'utf8',
    );
    const match = schemaSql.match(
        /insert into miru_internal\.schema_baseline \(version\)\s+values \('(\d{14})'\)/i,
    );
    assert.ok(match, 'schema.sql must embed miru_internal.schema_baseline');
    const latest = MIGRATIONS.at(-1)!.version;
    assert.equal(match[1], latest);

    const dir = resolveMigrationsDir(serverRoot);
    const full = createMockSqlClient({
        existingProfilesTable: true,
        schemaBaselineVersion: latest,
    });
    const fullResult = await runMigrations(full.client, { migrationsDir: dir });
    assert.equal(fullResult.baselineAdopted, true);
    assert.equal(fullResult.alreadyCurrent, true);
    assert.deepEqual(fullResult.applied, []);
    assert.deepEqual(
        [...full.committed].sort(),
        MIGRATIONS.map((m) => m.version),
    );

    const midVersion = MIGRATIONS[MIGRATIONS.length - 2]!.version;
    const partial = createMockSqlClient({
        existingProfilesTable: true,
        schemaBaselineVersion: midVersion,
    });
    const partialResult = await runMigrations(partial.client, {
        migrationsDir: dir,
    });
    assert.equal(partialResult.baselineAdopted, true);
    assert.deepEqual(partialResult.applied, [MIGRATIONS.at(-1)!.filename]);
});

test('failed migration rolls back cleanly and still releases advisory lock', async () => {
    const mock = createMockSqlClient({
        failOnSqlContaining: 'checkin_sessions',
    });
    const dir = resolveMigrationsDir(serverRoot);

    await assert.rejects(
        () => runMigrations(mock.client, { migrationsDir: dir }),
        /simulated DDL syntax failure/,
    );
    // First two succeeded and committed; third rolled back and was not recorded.
    assert.deepEqual(
        [...mock.committed].sort(),
        MIGRATIONS.slice(0, 2).map((m) => m.version),
    );
    assert.ok(mock.queries.some((q) => q.sql === 'ROLLBACK'));
    assert.equal(mock.isUnlocked(), true);
});

test('rejects startup when database contains a migration newer than this server', async () => {
    const mock = createMockSqlClient({
        initialApplied: ['20990101000000'],
    });
    const dir = resolveMigrationsDir(serverRoot);

    await assert.rejects(
        () => runMigrations(mock.client, { migrationsDir: dir }),
        /The database is newer than this server/,
    );
    assert.equal(mock.isUnlocked(), true);
});

test('shouldUseSsl enables SSL for remote Supabase hosts and disables for localhost or sslmode=disable', () => {
    assert.equal(
        shouldUseSsl(
            'postgresql://postgres.ref:pw@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres',
        ),
        true,
    );
    assert.equal(
        shouldUseSsl('postgresql://postgres:pw@127.0.0.1:5432/postgres'),
        false,
    );
    assert.equal(
        shouldUseSsl('postgresql://postgres:pw@localhost:5432/postgres'),
        false,
    );
    assert.equal(
        shouldUseSsl(
            'postgresql://postgres:pw@db.example.com:5432/postgres?sslmode=disable',
        ),
        false,
    );
});

test('destructive daily entry_date migration clears check-in tables without backfilling week_start', () => {
    const dir = resolveMigrationsDir(serverRoot);
    const entry = MIGRATIONS.find((m) =>
        m.filename.includes('destructive_reset_daily_entry_date'),
    );
    assert.ok(
        entry,
        'destructive daily entry_date migration must be registered',
    );
    const sql = readFileSync(join(dir, entry.filename), 'utf8');
    assert.match(sql, /DESTRUCTIVE MIGRATION/i);
    assert.match(sql, /delete from (?:public\.)?checkin_sessions/i);
    assert.match(sql, /delete from (?:public\.)?weekly_checkins/i);
    assert.match(sql, /drop column if exists week_start/i);
    assert.match(sql, /drop column if exists week_end/i);
    assert.match(sql, /add column if not exists entry_date date not null/i);
    assert.match(sql, /unique \(user_id, entry_date\)/i);
    assert.match(sql, /add column if not exists time_zone text/i);
    assert.doesNotMatch(sql, /set entry_date = week_start/i);
});

test('the check-in reminder migration adds an opt-in reminder that starts off', () => {
    const dir = resolveMigrationsDir(serverRoot);
    const entry = MIGRATIONS.find((m) =>
        m.filename.includes('add_checkin_reminder'),
    );
    assert.ok(entry, 'check-in reminder migration must be registered');
    const sql = readFileSync(join(dir, entry.filename), 'utf8');
    assert.match(
        sql,
        /add column if not exists reminder_enabled boolean not null default false/i,
    );
    assert.match(sql, /add column if not exists reminder_time time/i);
    // Only the rollback comment may mention dropping anything.
    assert.doesNotMatch(sql, /^(?!--).*(drop|delete from)/im);
});
