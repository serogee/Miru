// One-command local startup: scaffold env files, validate them, install if
// needed, preflight ports, then run the API and the client together.
// No environment values are ever printed.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const checkOnly = process.argv.includes('--check');
const apiPort = 5187;
const clientPort = 5173;

const REQUIRED = {
    'demo-server/.env': ['AI_API_KEY', 'SUPABASE_URL', 'SUPABASE_ANON_KEY'],
    'client/.env': ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'],
};

function fail(message) {
    console.error(`\n[npm run dev] ${message}\n`);
    process.exit(1);
}

function ensureEnv(relative) {
    const file = join(root, relative);
    if (!existsSync(file)) {
        const example = join(dirname(file), '.env.example');
        if (!existsSync(example))
            fail(`Missing ${example}. Cannot scaffold ${relative}.`);
        copyFileSync(example, file);
        console.log(
            `[npm run dev] Created ${relative} from .env.example — fill it in now.`,
        );
    }
    return file;
}

function readEnv(file) {
    const values = new Map();
    for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        const match = line
            .replace(/^export\s+/, '')
            .match(/^([A-Z0-9_]+)\s*=\s*(.*)$/);
        if (!match) continue;
        let value = match[2].trim();
        if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
        )
            value = value.slice(1, -1);
        values.set(match[1], value.trim());
    }
    return values;
}

function validate(env) {
    for (const [relative, keys] of Object.entries(REQUIRED))
        for (const key of keys)
            if (!env[relative].get(key))
                fail(
                    `"${key}" is empty in ${relative}. Edit that file, then run npm run dev again.`,
                );

    const server = env['demo-server/.env'];
    const client = env['client/.env'];
    if (
        [...client.keys()].some(
            (key) => key === 'AI_API_KEY' || key.startsWith('VITE_AI_'),
        )
    )
        fail(
            'The Gemini key must never be in client/.env or any VITE_ variable.',
        );

    const same = (a, b) => a.replace(/\/+$/, '') === b.replace(/\/+$/, '');
    if (
        !same(client.get('VITE_SUPABASE_URL'), server.get('SUPABASE_URL')) ||
        client.get('VITE_SUPABASE_ANON_KEY') !== server.get('SUPABASE_ANON_KEY')
    )
        fail(
            'client/.env and demo-server/.env must use the same Supabase project ' +
                '(same URL and anon key). Fix them, then run npm run dev again.',
        );
}

function run(command, args, cwd = root) {
    return new Promise((done, reject) => {
        const child = spawn(command, args, {
            cwd,
            stdio: 'inherit',
            shell: process.platform === 'win32',
        });
        child.on('error', reject);
        child.on('exit', (code) => done(code ?? 1));
    });
}

async function installIfMissing() {
    for (const relative of ['', 'demo-server', 'client']) {
        const folder = relative ? join(root, relative) : root;
        if (existsSync(join(folder, 'node_modules'))) continue;
        console.log(
            `[npm run dev] Installing dependencies in ${relative || '.'}...`,
        );
        const code = await run('npm', ['ci'], folder);
        if (code !== 0) fail(`npm ci failed in ${relative || '.'}.`);
    }
}

function listening(port, host) {
    return new Promise((done) => {
        const server = createServer();
        server.once('error', (error) =>
            done(['EADDRINUSE', 'EACCES'].includes(error.code)),
        );
        server.once('listening', () => server.close(() => done(false)));
        server.listen(port, host);
    });
}

async function preflightPorts() {
    for (const port of [apiPort, clientPort]) {
        if (
            (
                await Promise.all([
                    listening(port, '127.0.0.1'),
                    listening(port, '::1'),
                ])
            ).some(Boolean)
        )
            fail(
                `Port ${port} is already in use. Stop the existing server first ` +
                    '(Ctrl+C in its terminal, or Stop-Process on its PID), then retry.',
            );
    }
}

async function waitForApi(timeoutMs = 30000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            const response = await fetch(`http://127.0.0.1:${apiPort}/health`, {
                signal: AbortSignal.timeout(1500),
            });
            if (response.ok) return true;
        } catch {
            // API still starting.
        }
        await new Promise((done) => setTimeout(done, 400));
    }
    return false;
}

const children = [];
function stopChildren() {
    for (const child of children) {
        if (child.exitCode !== null) continue;
        try {
            if (process.platform === 'win32')
                spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
                    stdio: 'ignore',
                });
            else process.kill(-child.pid, 'SIGTERM');
        } catch {
            // Already gone.
        }
    }
}

function start(script) {
    const child = spawn('npm', ['run', script], {
        cwd: root,
        stdio: 'inherit',
        shell: process.platform === 'win32',
        detached: process.platform !== 'win32',
    });
    children.push(child);
    return child;
}

async function main() {
    const env = {};
    for (const relative of Object.keys(REQUIRED))
        env[relative] = readEnv(ensureEnv(relative));
    validate(env);
    console.log('[npm run dev] Environment looks good.');
    if (checkOnly) return;

    await installIfMissing();
    await preflightPorts();

    const api = start('ds:dev');
    const client = start('c:dev');
    for (const child of [api, client])
        child.on('exit', (code) => {
            if (child.exitCode === 0 && code === 0) return;
            stopChildren();
            process.exit(code ?? 1);
        });
    const stop = () => {
        stopChildren();
        process.exit(0);
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);

    if (!(await waitForApi())) {
        stopChildren();
        fail(
            'The API did not become ready on port 5187. Check the output above.',
        );
    }
    console.log(
        `\n[npm run dev] Ready — open http://localhost:${clientPort}/\n`,
    );
}

main().catch((error) => {
    stopChildren();
    fail(error instanceof Error ? error.message : String(error));
});
