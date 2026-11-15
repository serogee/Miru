import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import prettier from 'prettier';

const check = process.argv.includes('--check');
const base = process.env.FORMAT_BASE || 'HEAD';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const files = [
    ...new Set([
        ...git('diff', '--name-only', '--diff-filter=ACMR', base, '--').split(
            '\n',
        ),
        ...git('ls-files', '--others', '--exclude-standard').split('\n'),
    ]),
].filter(Boolean);
let checked = 0;
let failed = false;
for (const file of files) {
    const info = await prettier.getFileInfo(file, {
        ignorePath: '.prettierignore',
    });
    if (info.ignored || !info.inferredParser) continue;
    const options = {
        ...(await prettier.resolveConfig(file, { editorconfig: true })),
        filepath: file,
    };
    const before = await readFile(file, 'utf8');
    let after = await prettier.format(before, options);
    let stable = false;
    for (let pass = 0; pass < 5; pass++) {
        const repeated = await prettier.format(after, options);
        if (repeated === after) {
            stable = true;
            break;
        }
        after = repeated;
    }
    if (!stable) throw new Error(`Formatting does not converge: ${file}`);
    if (check && before !== after) {
        process.stderr.write(`Formatting differs: ${file}\n`);
        failed = true;
    } else if (!check && before !== after) {
        await writeFile(file, after);
    }
    if ((await prettier.format(after, options)) !== after) {
        throw new Error(`Formatting is not idempotent: ${file}`);
    }
    checked++;
}
process.stdout.write(
    `${checked} changed text files ${check ? 'checked' : 'formatted'}; second-pass stability checked.\n`,
);
process.exitCode = failed ? 1 : 0;
