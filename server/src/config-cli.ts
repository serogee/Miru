import { resolve } from 'node:path';
import { loadReleaseTarget, publishRelease, readRelease } from './config.ts';

const root = process.cwd();
const command = process.argv[2];
const draftArg = process.argv[3];
try {
    if (command === 'publish') {
        const activate = !process.argv.includes('--no-activate');
        const release = await publishRelease(
            root,
            resolve(root, draftArg || 'config/drafts/miru-weekly-demo-1'),
            activate,
        );
        console.log(
            `Published ${release.manifest.releaseId}: ${release.questions.questions.length} questions, ${release.forms.forms.length * 3} appearances.`,
        );
    } else if (draftArg) {
        const release = await readRelease(resolve(root, draftArg), false);
        console.log(
            `Validated ${release.manifest.releaseId}: ${release.questions.questions.length} questions, ${release.forms.forms.length * 3} appearances.`,
        );
    } else {
        const target = await loadReleaseTarget(root);
        if (target.kind === 'single') {
            console.log(
                `Validated ${target.release.manifest.releaseId}: ${target.release.questions.questions.length} questions, ${target.release.forms.forms.length * 3} appearances.`,
            );
        } else {
            console.log(
                `Validated pair ${target.id} (${target.pediatric.manifest.releaseId} + ${target.adult.manifest.releaseId}): ${target.pediatric.questions.questions.length}/${target.adult.questions.questions.length} questions, ${target.pediatric.forms.forms.length * 3} appearances.`,
            );
        }
    }
} catch (error) {
    console.error(
        error instanceof Error ? error.message : 'Configuration is invalid.',
    );
    process.exitCode = 1;
}
