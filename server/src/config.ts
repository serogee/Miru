import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir, rename, cp, stat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import {
    QuestionsFileSchema,
    FormRulesSchema,
    BodyRulesSchema,
    FormsFileSchema,
    ReferenceSchema,
    ManifestSchema,
    ContextRulesSchema,
    type Release,
    type Manifest,
} from './model.ts';

export const sha256 = (value: Uint8Array | string): string =>
    createHash('sha256').update(value).digest('hex');
const documentSchemas = {
    questions: QuestionsFileSchema,
    rules: FormRulesSchema,
    bodyRules: BodyRulesSchema,
    forms: FormsFileSchema,
    reference: ReferenceSchema,
    context: ContextRulesSchema,
};
function unique(values: string[], label: string): void {
    if (new Set(values).size !== values.length)
        throw new Error(`Duplicate ${label}.`);
}
export function validateRelease(release: Release): void {
    const { questions, rules, forms, reference, bodyRules } = release;
    unique(
        questions.categories.map((c) => c.id),
        'category IDs',
    );
    unique(
        questions.questions.map((q) => q.id),
        'question IDs',
    );
    unique(
        [...rules.dimensions, ...(release.context?.dimensions || [])].map(
            (d) => d.id,
        ),
        'dimension IDs',
    );
    unique(
        forms.forms.map((f) => f.code),
        'form codes',
    );
    const categoryIds = new Set(questions.categories.map((c) => c.id));
    const byId = new Map(questions.questions.map((q) => [q.id, q]));
    for (const question of questions.questions) {
        if (!categoryIds.has(question.categoryId))
            throw new Error('Question refers to an unknown category.');
        unique(
            question.choices.map((c) => c.id),
            'choice IDs',
        );
        if (question.choices.filter((c) => c.kind === 'not-sure').length !== 1)
            throw new Error(
                'Each question requires five numeric choices and Not sure.',
            );
    }
    let codes = [''];
    const formQuestions = new Set(
        rules.dimensions.flatMap((d) => d.questionIds),
    );
    for (const dimension of [
        ...rules.dimensions,
        ...(release.context?.dimensions || []),
    ]) {
        unique(dimension.questionIds, 'dimension question IDs');
        const group = dimension.questionIds.map((id) => byId.get(id));
        if (group.some((q) => !q))
            throw new Error('Scoring refers to an unknown question.');
        if (!group.some((q) => q!.weight > 0))
            throw new Error('A dimension requires a positive question weight.');
        if (
            'minimumAnswered' in dimension &&
            (typeof dimension.minimumAnswered !== 'number' ||
                dimension.minimumAnswered >
                    group.filter((q) => q!.weight > 0).length ||
                !categoryIds.has(dimension.id) ||
                group.some(
                    (q) =>
                        q!.categoryId !== dimension.id ||
                        formQuestions.has(q!.id),
                ))
        )
            throw new Error(
                'Context rules require independent category questions and attainable coverage.',
            );
        const [lower, upper] = dimension.bands;
        if (
            lower.min !== 0 ||
            lower.max !== upper.min ||
            upper.max !== 100 ||
            lower.min >= lower.max ||
            upper.min >= upper.max ||
            lower.maxInclusive ||
            !upper.maxInclusive
        )
            throw new Error(
                'Result bands must cover 0 through 100 exactly once.',
            );
        unique(
            dimension.bands.map((b) => b.letter),
            'dimension letters',
        );
        if (!('minimumAnswered' in dimension))
            codes = codes.flatMap((code) =>
                dimension.bands.map((band) => code + band.letter),
            );
    }
    if (codes.some((code) => !forms.forms.some((form) => form.code === code)))
        throw new Error('The form catalog does not cover every code.');
    if (
        reference.id !== bodyRules.referenceId ||
        bodyRules.lowerZ >= bodyRules.upperZ ||
        bodyRules.supportedAgeYears[0] > bodyRules.supportedAgeYears[1]
    )
        throw new Error('Invalid body reference configuration.');
    for (const table of Object.values(reference.tables)) {
        unique(
            table.map((row) => String(row[0])),
            'reference ages',
        );
        if (
            table.length < 2 ||
            table.some((row, i) => i > 0 && row[0] !== table[i - 1][0] + 1)
        )
            throw new Error(
                'Reference rows must have consecutive monthly ages.',
            );
        if (
            table[0][0] > bodyRules.supportedAgeYears[0] * 12 - 1 ||
            table.at(-1)![0] < (bodyRules.supportedAgeYears[1] + 1) * 12
        )
            throw new Error(
                'The reference does not cover the supported age range.',
            );
    }
}
export function allAssets(release: Release) {
    return [
        release.forms.unassigned,
        ...release.forms.forms.flatMap((form) => Object.values(form.artwork)),
    ];
}
export async function readRelease(
    root: string,
    directory: string,
    verifyHashes = true,
    verifyAssets = true,
): Promise<Release> {
    const manifest = ManifestSchema.parse(
        JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8')),
    );
    const documents: Record<string, unknown> = {};
    for (const [key, schema] of Object.entries(documentSchemas)) {
        const entry = manifest.documents[key];
        if (!entry) {
            if (key === 'context' && manifest.schemaVersion === 1) continue;
            throw new Error(`Missing document: ${key}`);
        }
        const bytes = await readFile(join(directory, entry.file));
        if (verifyHashes && sha256(bytes) !== entry.sha256)
            throw new Error(`Published document changed: ${key}`);
        documents[key] = schema.parse(JSON.parse(bytes.toString('utf8')));
    }
    const release = { manifest, ...documents } as Release;
    validateRelease(release);
    if (verifyAssets) {
        for (const asset of allAssets(release)) {
            const file = resolve(root, 'media', asset.file);
            if (
                !file.startsWith(
                    resolve(root, 'media') +
                        '/'.replace(
                            '/',
                            process.platform === 'win32' ? '\\' : '/',
                        ),
                )
            )
                throw new Error(
                    'Artwork must stay inside the media directory.',
                );
            const bytes = await readFile(file);
            if (
                bytes.toString('ascii', 1, 4) !== 'PNG' ||
                bytes.readUInt32BE(16) !== asset.width ||
                bytes.readUInt32BE(20) !== asset.height
            )
                throw new Error(
                    `Artwork dimensions do not match: ${asset.file}`,
                );
            if (verifyHashes && sha256(bytes) !== manifest.assets[asset.file])
                throw new Error(`Published artwork changed: ${asset.file}`);
        }
    }
    return release;
}
export async function activeReleaseId(root: string): Promise<string> {
    const releaseId = JSON.parse(
        await readFile(join(root, 'config/active.json'), 'utf8'),
    ).releaseId;
    if (
        typeof releaseId !== 'string' ||
        !/^[a-z0-9][a-z0-9.-]*$/.test(releaseId)
    )
        throw new Error('Invalid release ID.');
    return releaseId;
}
export async function loadRelease(root: string, id?: string): Promise<Release> {
    const releaseId = id || (await activeReleaseId(root));
    if (!/^[a-z0-9][a-z0-9.-]*$/.test(releaseId))
        throw new Error('Invalid release ID.');
    return readRelease(root, join(root, 'config/releases', releaseId));
}
export async function publishRelease(
    root: string,
    draft: string,
    activate = true,
): Promise<Release> {
    const release = await readRelease(root, draft, false, true);
    const destination = join(
        root,
        'config/releases',
        release.manifest.releaseId,
    );
    try {
        await stat(destination);
        throw new Error('A published release cannot be overwritten.');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    const manifest: Manifest = structuredClone(release.manifest);
    for (const entry of Object.values(manifest.documents))
        entry.sha256 = sha256(await readFile(join(draft, entry.file)));
    manifest.assets = {};
    for (const asset of allAssets(release))
        manifest.assets[asset.file] = sha256(
            await readFile(join(root, 'media', asset.file)),
        );
    await mkdir(join(root, 'config/releases'), { recursive: true });
    const temporary = `${destination}.${randomUUID()}.tmp`;
    await cp(draft, temporary, { recursive: true });
    await writeFile(
        join(temporary, 'manifest.json'),
        JSON.stringify(manifest, null, 4) + '\n',
    );
    await readRelease(root, temporary);
    await rename(temporary, destination);
    if (activate) {
        const pointer = join(root, 'config', `active.${randomUUID()}.tmp`);
        await writeFile(
            pointer,
            JSON.stringify({ releaseId: manifest.releaseId }, null, 4) + '\n',
        );
        await rename(pointer, join(root, 'config/active.json'));
    }
    return loadRelease(root, manifest.releaseId);
}
