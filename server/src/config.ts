import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir, rename, cp, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { resolveCalculator } from './calculators/index.ts';
import {
    QuestionsFileSchema,
    FormRulesSchema,
    BodyRulesSchema,
    FormsFileSchema,
    ReferenceSchema,
    ReferencesFileSchema,
    ManifestSchema,
    ContextRulesSchema,
    type Release,
    type ReleaseTarget,
    type Manifest,
} from './model.ts';

export const RELEASE_ID_RE = /^[a-z0-9][a-z0-9.-]*$/;

export const sha256 = (value: Uint8Array | string): string =>
    createHash('sha256').update(value).digest('hex');

const documentSchemas = {
    questions: QuestionsFileSchema,
    rules: FormRulesSchema,
    bodyRules: BodyRulesSchema,
    forms: FormsFileSchema,
    reference: ReferenceSchema,
    context: ContextRulesSchema,
    references: ReferencesFileSchema,
};

function unique(values: string[], label: string): void {
    if (new Set(values).size !== values.length)
        throw new Error(`Duplicate ${label}.`);
}

export function validateRelease(release: Release): void {
    const { questions, rules, forms, reference, bodyRules, references } =
        release;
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
    const referenceIds = new Set<string>();
    if (references) {
        unique(
            references.entries.map((e) => e.id),
            'reference IDs',
        );
        for (const entry of references.entries) referenceIds.add(entry.id);
    }

    const categoryIds = new Set(questions.categories.map((c) => c.id));
    const byId = new Map(questions.questions.map((q) => [q.id, q]));
    for (const question of questions.questions) {
        if (!categoryIds.has(question.categoryId))
            throw new Error('Question refers to an unknown category.');
        unique(
            question.choices.map((c) => c.id),
            'choice IDs',
        );
        const notSureCount = question.choices.filter(
            (c) => c.kind === 'not-sure',
        ).length;
        if (questions.schemaVersion < 3 && notSureCount !== 1) {
            throw new Error(
                'Each question requires five numeric choices and Not sure.',
            );
        }
        if (question.referenceId && !referenceIds.has(question.referenceId)) {
            throw new Error(
                `Question "${question.id}" refers to an unknown reference "${question.referenceId}".`,
            );
        }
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
        const resolvedQuestions = group.map((q) => q!);
        const calculator = resolveCalculator(dimension.method);
        calculator.validateDimension(dimension, resolvedQuestions);
        if (
            'minimumAnswered' in dimension &&
            (typeof dimension.minimumAnswered !== 'number' ||
                dimension.minimumAnswered >
                    resolvedQuestions.filter((q) => q.weight > 0).length ||
                !categoryIds.has(dimension.id) ||
                resolvedQuestions.some(
                    (q) =>
                        q.categoryId !== dimension.id ||
                        formQuestions.has(q.id),
                ))
        )
            throw new Error(
                'Context rules require independent category questions and attainable coverage.',
            );
        const letters = calculator.dimensionLetters(dimension);
        unique(letters, 'dimension letters');
        if (!('minimumAnswered' in dimension))
            codes = codes.flatMap((code) =>
                letters.map((letter) => code + letter),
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

export function validateReleasePair(pediatric: Release, adult: Release): void {
    if (pediatric.manifest.releaseId === adult.manifest.releaseId) {
        throw new Error(
            'Pediatric and adult releases must have distinct release IDs.',
        );
    }
    for (const key of ['forms', 'bodyRules', 'reference'] as const) {
        const pedHash = pediatric.manifest.documents[key]?.sha256;
        const adultHash = adult.manifest.documents[key]?.sha256;
        if (!pedHash || pedHash !== adultHash) {
            throw new Error(
                `Age-routed release pair must share identical ${key} documents.`,
            );
        }
    }
}

export function sharedRelease(target: ReleaseTarget): Release {
    return target.kind === 'single' ? target.release : target.pediatric;
}

export async function readRelease(
    directory: string,
    verifyHashes = true,
): Promise<Release> {
    const manifest = ManifestSchema.parse(
        JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8')),
    );
    const documents: Record<string, unknown> = {};
    for (const [key, schema] of Object.entries(documentSchemas)) {
        const entry = manifest.documents[key];
        if (!entry) {
            if (key === 'context' && manifest.schemaVersion === 1) continue;
            if (key === 'references') continue;
            throw new Error(`Missing document: ${key}`);
        }
        const bytes = await readFile(join(directory, entry.file));
        if (verifyHashes && sha256(bytes) !== entry.sha256)
            throw new Error(`Published document changed: ${key}`);
        documents[key] = schema.parse(JSON.parse(bytes.toString('utf8')));
    }
    const release = { manifest, ...documents } as Release;
    validateRelease(release);
    return release;
}

async function hasManifest(directory: string): Promise<boolean> {
    try {
        await stat(join(directory, 'manifest.json'));
        return true;
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
        throw error;
    }
}

export async function activeReleaseId(root: string): Promise<string> {
    const envOverride = process.env.MIRU_RELEASE_ID?.trim();
    const releaseId =
        envOverride ||
        JSON.parse(await readFile(join(root, 'config/active.json'), 'utf8'))
            .releaseId;
    if (typeof releaseId !== 'string' || !RELEASE_ID_RE.test(releaseId))
        throw new Error('Invalid release ID.');
    return releaseId;
}

export async function loadReleaseTarget(
    root: string,
    id?: string,
): Promise<ReleaseTarget> {
    const targetId = id || (await activeReleaseId(root));
    if (!RELEASE_ID_RE.test(targetId)) throw new Error('Invalid release ID.');
    const releasesDir = join(root, 'config/releases');
    const singleDir = join(releasesDir, targetId);
    if (await hasManifest(singleDir)) {
        return { kind: 'single', release: await readRelease(singleDir) };
    }
    const pediatricId = `${targetId}-pediatric`;
    const adultId = `${targetId}-adult`;
    const pediatricDir = join(releasesDir, pediatricId);
    const adultDir = join(releasesDir, adultId);
    const [hasPed, hasAdult] = await Promise.all([
        hasManifest(pediatricDir),
        hasManifest(adultDir),
    ]);
    if (hasPed && hasAdult) {
        const [pediatric, adult] = await Promise.all([
            readRelease(pediatricDir),
            readRelease(adultDir),
        ]);
        validateReleasePair(pediatric, adult);
        return { kind: 'pair', id: targetId, pediatric, adult };
    }
    if (hasPed || hasAdult) {
        const missing = hasPed ? adultId : pediatricId;
        throw new Error(
            `Incomplete age-routed release pair for "${targetId}": missing "${missing}".`,
        );
    }
    throw new Error(`Release "${targetId}" was not found.`);
}

export async function loadRelease(root: string, id?: string): Promise<Release> {
    if (id) {
        if (!RELEASE_ID_RE.test(id)) throw new Error('Invalid release ID.');
        return readRelease(join(root, 'config/releases', id));
    }
    return sharedRelease(await loadReleaseTarget(root));
}

export async function publishRelease(
    root: string,
    draft: string,
    activate = true,
): Promise<Release> {
    const release = await readRelease(draft, false);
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
    // Mimu are drawn by the pixel doll rig, so releases publish no artwork.
    manifest.assets = {};
    await mkdir(join(root, 'config/releases'), { recursive: true });
    const temporary = `${destination}.${randomUUID()}.tmp`;
    await cp(draft, temporary, { recursive: true });
    await writeFile(
        join(temporary, 'manifest.json'),
        JSON.stringify(manifest, null, 4) + '\n',
    );
    await readRelease(temporary);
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
