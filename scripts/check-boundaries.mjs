// Import-boundary check:
// 1. Client pages, components, and AppRoutes must never import Supabase or
//    retired client/src/lib/* helpers directly.
// 2. Pure server modules (assessment, dates, mimu-context) must never import
//    Fastify, Supabase, or filesystem modules.
// 3. The shared Mimu rig must stay free of platform imports and browser
//    globals.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

function walk(dir) {
    const out = [];
    for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) out.push(...walk(full));
        else if (/\.(ts|tsx|js|mjs)$/.test(entry)) out.push(full);
    }
    return out;
}

const IMPORT_RE =
    /\b(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;

function importsOf(file) {
    const source = readFileSync(file, 'utf8');
    const found = [];
    for (const match of source.matchAll(IMPORT_RE)) {
        const spec = match[1] || match[2];
        if (spec) found.push(spec);
    }
    return found;
}

const violations = [];

// 1. Client UI boundary: no direct Supabase or retired helper access.
const clientUiFiles = [
    ...walk(join(root, 'client/src/pages')),
    ...walk(join(root, 'client/src/components')),
    join(root, 'client/src/App.tsx'),
    join(root, 'client/src/app/AppRoutes.tsx'),
];
const forbiddenClientSpecs = [
    /^@supabase\//,
    /(^|\/)lib\/supabase(?:\.[a-z]+)?$/,
    /(^|\/)lib\/data(?:\.[a-z]+)?$/,
    /(^|\/)lib\/history(?:\.[a-z]+)?$/,
    /(^|\/)lib\/ai(?:\.[a-z]+)?$/,
    /(^|\/)lib\/session(?:\.[a-z]+)?$/,
    /(^|\/)lib\/export(?:\.[a-z]+)?$/,
];

for (const file of clientUiFiles) {
    for (const spec of importsOf(file)) {
        if (forbiddenClientSpecs.some((re) => re.test(spec))) {
            violations.push(
                `${relative(root, file)} must not import "${spec}"`,
            );
        }
    }
}

// 2. Pure server logic boundary: no Fastify, Supabase, or filesystem imports.
const pureServerFiles = [
    join(root, 'server/src/assessment.ts'),
    join(root, 'server/src/dates.ts'),
    join(root, 'server/src/errors.ts'),
    join(root, 'server/src/mimu-context.ts'),
];
const forbiddenPureSpecs = [
    /^fastify$/,
    /^node:fs/,
    /^@supabase\//,
    /(^|\/)store\/supabase(?:\.[a-z]+)?$/,
];

for (const file of pureServerFiles) {
    for (const spec of importsOf(file)) {
        if (forbiddenPureSpecs.some((re) => re.test(spec))) {
            violations.push(
                `${relative(root, file)} must not import "${spec}"`,
            );
        }
    }
}

// 3. Mimu rig boundary: the shared rig runs in the browser and in Node, so it
//    must not import platform modules or use browser globals.
const rigFiles = walk(join(root, 'shared/mimu-rig'));
const forbiddenRigSpecs = [/^fastify$/, /^node:/, /^@supabase\//];
const browserGlobals =
    /\b(?:document|window|HTMLCanvasElement|CanvasRenderingContext2D|OffscreenCanvas)\b/;
for (const file of rigFiles) {
    for (const spec of importsOf(file)) {
        if (forbiddenRigSpecs.some((re) => re.test(spec))) {
            violations.push(
                `${relative(root, file)} must not import "${spec}"`,
            );
        }
    }
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, index) => {
        if (browserGlobals.test(line))
            violations.push(
                `${relative(root, file)}:${index + 1} must not use browser globals`,
            );
    });
}

if (violations.length) {
    console.error('Import boundary violations found:');
    for (const v of violations) console.error(`  - ${v}`);
    process.exit(1);
}
console.log(
    `Import boundaries verified (${clientUiFiles.length} client UI files, ${pureServerFiles.length} pure server files, ${rigFiles.length} rig files).`,
);
