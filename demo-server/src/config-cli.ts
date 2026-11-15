import { resolve } from 'node:path';
import { loadRelease, publishRelease, readRelease } from './config.ts';

const root = process.cwd();
const command = process.argv[2];
const draftArg = process.argv[3];
try {
    const release =
        command === 'publish'
            ? await publishRelease(
                  root,
                  resolve(root, draftArg || 'config/drafts/miru-weekly-demo-1'),
              )
            : draftArg
              ? await readRelease(root, resolve(root, draftArg), false)
              : await loadRelease(root);
    console.log(
        `${command === 'publish' ? 'Published' : 'Validated'} ${release.manifest.releaseId}: ${release.questions.questions.length} questions, ${release.forms.forms.length * 3} appearances.`,
    );
} catch (error) {
    console.error(
        error instanceof Error ? error.message : 'Configuration is invalid.',
    );
    process.exitCode = 1;
}
