import { mkdir, mkdtemp, rm, cp } from 'node:fs/promises';
import { resolve, join, sep } from 'node:path';
import { publishRelease, readRelease } from '../src/config.ts';
import type { Release } from '../src/model.ts';

export const serverRoot = resolve(import.meta.dirname, '..');
const testBase = resolve(serverRoot, '../.local/backend-tests');
export async function draftRelease(): Promise<Release> {
    return readRelease(
        join(serverRoot, 'config/drafts/miru-weekly-demo-1'),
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
        const dimension = config.rules.dimensions[index]!;
        if (dimension.method === 'promis-sum-t@1') {
            const high = dimension.letters[1] === code[index];
            const choices = question.choices
                .filter(
                    (c) => c.kind !== 'not-sure' && typeof c.score === 'number',
                )
                .sort((a, b) => a.score! - b.score!);
            return {
                questionId: question.id,
                choiceId: (high ? choices.at(-1)! : choices[0]!).id,
            };
        }
        const high = dimension.bands[1]!.letter === code[index];
        const choices = question.choices
            .filter(
                (c) =>
                    c.kind !== 'not-sure' && typeof c.percentage === 'number',
            )
            .sort((a, b) => a.percentage! - b.percentage!);
        return {
            questionId: question.id,
            choiceId: (high ? choices.at(-1)! : choices[0]!).id,
        };
    });
}
