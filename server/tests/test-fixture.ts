import { mkdir, mkdtemp, readFile, writeFile, rm, cp } from 'node:fs/promises';
import { resolve, join, sep } from 'node:path';
import { publishRelease, allAssets, readRelease } from '../src/config.ts';
import type { Release } from '../src/model.ts';

export const serverRoot = resolve(import.meta.dirname, '..');
const testBase = resolve(serverRoot, '../.local/backend-tests');
export async function draftRelease(): Promise<Release> {
    return readRelease(
        serverRoot,
        join(serverRoot, 'config/drafts/miru-weekly-demo-1'),
        false,
        false,
    );
}
export async function fixture(draftName = 'miru-weekly-demo-1') {
    await mkdir(testBase, { recursive: true });
    const root = await mkdtemp(join(testBase, 'run-'));
    await mkdir(join(root, 'config'), { recursive: true });
    await cp(
        join(serverRoot, 'config/demo-samples.json'),
        join(root, 'config/demo-samples.json'),
    );
    const draft = join(root, 'config/drafts', draftName);
    await cp(join(serverRoot, 'config/drafts', draftName), draft, {
        recursive: true,
    });
    const config = await readRelease(
        serverRoot,
        join(serverRoot, 'config/drafts', draftName),
        false,
        false,
    );
    const forms = structuredClone(config.forms);
    const pixel = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==',
        'base64',
    );
    for (const asset of [
        forms.unassigned,
        ...forms.forms.flatMap((f) => Object.values(f.artwork)),
    ]) {
        asset.width = 1;
        asset.height = 1;
        const path = join(root, 'media', asset.file);
        await mkdir(resolve(path, '..'), { recursive: true });
        await writeFile(path, pixel);
    }
    await writeFile(join(draft, 'forms.json'), JSON.stringify(forms));
    const release = await publishRelease(root, draft);
    return {
        root,
        release,
        draft,
        async cleanup() {
            const target = resolve(root);
            if (!target.startsWith(testBase + sep))
                throw new Error('Test cleanup escaped its workspace.');
            await rm(target, { recursive: true, force: true });
        },
    };
}
export function answersFor(config: Release, code = 'RPCE') {
    return config.questions.questions.map((question) => {
        const index = config.rules.dimensions.findIndex((d) =>
            d.questionIds.includes(question.id),
        );
        if (index < 0)
            return {
                questionId: question.id,
                choiceId: question.choices[2].id,
            };
        const high =
            config.rules.dimensions[index].bands[1].letter === code[index];
        const choices = question.choices
            .filter((c) => c.percentage !== null)
            .sort((a, b) => a.percentage! - b.percentage!);
        return {
            questionId: question.id,
            choiceId: (high ? choices.at(-1)! : choices[0]).id,
        };
    });
}
