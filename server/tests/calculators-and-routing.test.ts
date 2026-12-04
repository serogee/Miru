import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { emptyProfile } from '../../shared/contracts.ts';
import { calculate, displayQuestions } from '../src/assessment.ts';
import { resolveCalculator } from '../src/calculators/index.ts';
import {
    activeReleaseId,
    loadRelease,
    loadReleaseTarget,
    publishRelease,
    validateRelease,
    validateReleasePair,
} from '../src/config.ts';
import { createApp } from '../src/server.ts';
import { answersFor, serverRoot } from './test-fixture.ts';

const testBase = resolve(serverRoot, '../.local/backend-tests');

function linearRawToT(
    minRaw: number,
    maxRaw: number,
): Record<string, [number, number]> {
    const table: Record<string, [number, number]> = {};
    for (let raw = minRaw; raw <= maxRaw; raw++) {
        const tScore = Number((35 + (raw - minRaw) * 2.5).toFixed(1));
        table[String(raw)] = [tScore, 3.2];
    }
    return table;
}

async function createSyntheticPairWorkspace(
    baseId = 'miru-weekly-synth',
    options?: {
        omitAdult?: boolean;
        mismatchForms?: boolean;
        hideContextScores?: boolean;
    },
) {
    await mkdir(testBase, { recursive: true });
    const root = await mkdtemp(join(testBase, 'pair-'));
    await mkdir(join(root, 'config/drafts'), { recursive: true });
    await cp(
        join(serverRoot, 'config/demo-samples.json'),
        join(root, 'config/demo-samples.json'),
    );
    const demo7Dir = join(serverRoot, 'config/releases/miru-weekly-demo-7');
    const demo7Questions = JSON.parse(
        await readFile(join(demo7Dir, 'questions.json'), 'utf8'),
    );
    const demo7Context = JSON.parse(
        await readFile(join(demo7Dir, 'context-rules.json'), 'utf8'),
    );

    const buildDraft = async (variant: 'pediatric' | 'adult') => {
        const releaseId = `${baseId}-${variant}`;
        const draftDir = join(root, 'config/drafts', releaseId);
        await mkdir(draftDir, { recursive: true });
        for (const sharedFile of [
            'forms.json',
            'body-rules.json',
            'reference.json',
        ]) {
            await cp(join(demo7Dir, sharedFile), join(draftDir, sharedFile));
        }
        if (variant === 'adult' && options?.mismatchForms) {
            const forms = JSON.parse(
                await readFile(join(draftDir, 'forms.json'), 'utf8'),
            );
            forms.version = 'mismatch-version';
            await writeFile(
                join(draftDir, 'forms.json'),
                JSON.stringify(forms, null, 4) + '\n',
            );
        }

        const makeScoredChoices = (collapsedTop = false) => [
            { id: 'c1', label: 'Never', kind: 'frequency', score: 1 },
            { id: 'c2', label: 'Rarely', kind: 'frequency', score: 2 },
            { id: 'c3', label: 'Sometimes', kind: 'frequency', score: 3 },
            { id: 'c4', label: 'Often', kind: 'frequency', score: 4 },
            {
                id: 'c5',
                label: 'Always',
                kind: 'frequency',
                score: collapsedTop ? 4 : 5,
            },
        ];

        const coreIds =
            variant === 'pediatric'
                ? {
                      rest: ['w001c', 'w011c', 'w028c', 'w029c_r'],
                      feelings: ['pa1', 'pa2', 'pa3', 'pa4'],
                      pressure: ['ps1', 'ps2', 'ps3', 'ps4'],
                      energy: ['pf1', 'pf2', 'pf3', 'pf4'],
                  }
                : {
                      rest: ['as1', 'as2', 'as3', 'as4'],
                      feelings: ['ad1', 'ad2', 'ad3', 'ad4'],
                      pressure: ['aa1', 'aa2', 'aa3', 'aa4'],
                      energy: ['af1', 'af2', 'af3', 'af4'],
                  };

        const coreQuestions = (
            ['rest', 'feelings', 'pressure', 'energy'] as const
        ).flatMap((categoryId) =>
            coreIds[categoryId].map((id) => ({
                id,
                categoryId,
                stem: 'In the past 7 days...',
                prompt: `${variant} ${categoryId} item ${id}`,
                help: null,
                allowNotSure: false,
                referenceId: `${variant}-${categoryId}`,
                citationText: `Sample ${variant} ${categoryId} attribution`,
                choices: makeScoredChoices(
                    variant === 'pediatric' && id === 'w029c_r',
                ),
            })),
        );

        const contextQuestions = demo7Questions.questions
            .filter(
                (q: { categoryId: string }) =>
                    !['rest', 'feelings', 'pressure', 'energy'].includes(
                        q.categoryId,
                    ),
            )
            .map((q: Record<string, unknown>) => ({
                ...q,
                allowNotSure: false,
                choices: (q.choices as Array<{ kind: string }>).filter(
                    (c) => c.kind !== 'not-sure',
                ),
            }));

        const questionsFile = {
            schemaVersion: 3,
            id: releaseId,
            version: '1.0.0-synth',
            categories: demo7Questions.categories,
            questions: [...coreQuestions, ...contextQuestions],
        };

        const restRawToT =
            variant === 'pediatric' ? linearRawToT(4, 19) : linearRawToT(4, 20);
        const standardRawToT = linearRawToT(4, 20);
        const fatigueBands = [
            {
                min: null,
                max: 55,
                maxInclusive: false,
                label: 'Within normal limits',
            },
            { min: 55, max: 60, maxInclusive: false, label: 'Mild' },
            { min: 60, max: 70, maxInclusive: false, label: 'Moderate' },
            { min: 70, max: null, maxInclusive: true, label: 'Severe' },
        ];

        const rulesFile = {
            version: '1.0.0-synth',
            disclosure: `Synthetic ${variant} T-score rules.`,
            dimensions: [
                {
                    id: 'rest',
                    label: 'Rest',
                    method: 'promis-sum-t@1',
                    questionIds: coreIds.rest,
                    instrument: `Synthetic ${variant} Rest 4a`,
                    tableVersion: 'Synthetic Manual 2026 p.1',
                    direction: 'higher-worse',
                    rawToT: restRawToT,
                    letterCut: 55,
                    letters: ['R', 'S'],
                    normBands: [],
                },
                {
                    id: 'feelings',
                    label: 'Feelings',
                    method: 'promis-sum-t@1',
                    questionIds: coreIds.feelings,
                    instrument: `Synthetic ${variant} Feelings 4a`,
                    tableVersion: 'Synthetic Manual 2026 p.2',
                    direction:
                        variant === 'pediatric'
                            ? 'higher-better'
                            : 'higher-worse',
                    rawToT: standardRawToT,
                    letterCut: variant === 'pediatric' ? 45 : 55,
                    letters: variant === 'pediatric' ? ['L', 'P'] : ['P', 'L'],
                    normBands: [],
                },
                {
                    id: 'pressure',
                    label: 'Pressure',
                    method: 'promis-sum-t@1',
                    questionIds: coreIds.pressure,
                    instrument: `Synthetic ${variant} Pressure 4a`,
                    tableVersion: 'Synthetic Manual 2026 p.3',
                    direction: 'higher-worse',
                    rawToT: standardRawToT,
                    letterCut: 55,
                    letters: ['C', 'T'],
                    normBands: [],
                },
                {
                    id: 'energy',
                    label: 'Energy',
                    method: 'promis-sum-t@1',
                    questionIds: coreIds.energy,
                    instrument: `Synthetic ${variant} Fatigue 4a`,
                    tableVersion: 'Synthetic Manual 2026 p.4',
                    direction: 'higher-worse',
                    rawToT: standardRawToT,
                    letterCut: 55,
                    letters: ['E', 'D'],
                    normBands: fatigueBands,
                },
            ],
        };

        const contextFile = {
            ...demo7Context,
            hideScore: options?.hideContextScores ?? true,
            dimensions: demo7Context.dimensions.map(
                (d: Record<string, unknown>) => ({
                    ...d,
                    method: 'weighted-mean@1',
                }),
            ),
        };

        const referencesFile = {
            version: '1.0.0-synth',
            placeholder: false,
            notice: `Reference list for ${variant}.`,
            ageRange: variant === 'pediatric' ? '13-17' : '18+',
            scoringNotes: [
                'Miru splits Mimu letters at T 55 (higher-worse) and T 45 (higher-better).',
            ],
            entries: (['rest', 'feelings', 'pressure', 'energy'] as const).map(
                (domain) => ({
                    id: `${variant}-${domain}`,
                    domain,
                    title: `Synthetic ${variant} ${domain} 4a`,
                    ageRange: variant === 'pediatric' ? '13-17' : '18+',
                    recallWindow: 'Past 7 days',
                    copyright: `Sample ${variant} ${domain} attribution`,
                }),
            ),
        };

        const manifest = {
            schemaVersion: 3,
            releaseId,
            documents: {
                questions: { file: 'questions.json', sha256: 'draft' },
                rules: { file: 'rules.json', sha256: 'draft' },
                bodyRules: { file: 'body-rules.json', sha256: 'draft' },
                forms: { file: 'forms.json', sha256: 'draft' },
                reference: { file: 'reference.json', sha256: 'draft' },
                context: { file: 'context-rules.json', sha256: 'draft' },
                references: { file: 'references.json', sha256: 'draft' },
            },
            assets: {},
        };

        await writeFile(
            join(draftDir, 'questions.json'),
            JSON.stringify(questionsFile, null, 4) + '\n',
        );
        await writeFile(
            join(draftDir, 'rules.json'),
            JSON.stringify(rulesFile, null, 4) + '\n',
        );
        await writeFile(
            join(draftDir, 'context-rules.json'),
            JSON.stringify(contextFile, null, 4) + '\n',
        );
        await writeFile(
            join(draftDir, 'references.json'),
            JSON.stringify(referencesFile, null, 4) + '\n',
        );
        await writeFile(
            join(draftDir, 'manifest.json'),
            JSON.stringify(manifest, null, 4) + '\n',
        );
        return publishRelease(root, draftDir, false);
    };

    const pediatric = await buildDraft('pediatric');
    const adult = options?.omitAdult ? null : await buildDraft('adult');
    await writeFile(
        join(root, 'config/active.json'),
        JSON.stringify({ releaseId: baseId }, null, 4) + '\n',
    );

    return {
        root,
        pediatric,
        adult,
        async cleanup() {
            const target = resolve(root);
            if (!target.startsWith(testBase + sep)) {
                throw new Error('Test cleanup escaped workspace.');
            }
            await rm(target, { recursive: true, force: true });
        },
    };
}

function cookieFrom(response: { headers: Record<string, unknown> }) {
    const raw = response.headers['set-cookie'];
    const header = Array.isArray(raw) ? raw[0] : raw;
    return typeof header === 'string' ? header.split(';')[0] : '';
}

test('weighted-mean@1 keeps miru-weekly-demo-1 through demo-7 scoring compatible and records methods', async () => {
    for (const id of [
        'miru-weekly-demo-1',
        'miru-weekly-demo-2',
        'miru-weekly-demo-3',
        'miru-weekly-demo-4',
        'miru-weekly-demo-5',
        'miru-weekly-demo-6',
        'miru-weekly-demo-7',
    ]) {
        const release = await loadRelease(serverRoot, id);
        const result = calculate(
            release,
            answersFor(release, 'RPCE'),
            emptyProfile,
        );
        assert.equal(result.code, 'RPCE', id);
        assert.equal(result.methods?.rest, 'weighted-mean@1', id);
        assert.equal(result.methods?.energy, 'weighted-mean@1', id);
        for (const ctxDim of result.contextDimensions) {
            assert.equal(ctxDim.hideScore ?? false, false, id);
            assert.equal(typeof ctxDim.percentage, 'number', id);
        }
    }
});

test('promis-sum-t@1 scores collapsed 4-19 and 4-20 tables, 55/45 cutoffs, official Fatigue normBands, and empty bands', async () => {
    const env = await createSyntheticPairWorkspace();
    try {
        // Test collapsed pediatric Rest (4..19) at max raw=19 -> T=72.5 -> S, normBand null
        const allTop = env.pediatric.questions.questions.map((q) => ({
            questionId: q.id,
            choiceId: q.choices.at(-1)!.id,
        }));
        const topResult = calculate(env.pediatric, allTop, emptyProfile);
        const rest = topResult.dimensions.find((d) => d.id === 'rest')!;
        assert.equal(rest.rawScore, 19);
        assert.equal(rest.tScore, 72.5);
        assert.equal(rest.standardError, 3.2);
        assert.equal(rest.letter, 'S');
        assert.equal(rest.normBand, null);
        assert.equal(rest.percentage, null);

        // Positive Affect (higher-better, letterCut 45): raw 8 -> T 45.0 -> P; raw 7 -> T 42.5 -> L
        const at45 = allTop.map((a) =>
            ['pa1', 'pa2', 'pa3', 'pa4'].includes(a.questionId)
                ? { questionId: a.questionId, choiceId: 'c2' } // 4 * 2 = 8 -> T 45.0
                : a,
        );
        const at45Result = calculate(env.pediatric, at45, emptyProfile);
        const feelings45 = at45Result.dimensions.find(
            (d) => d.id === 'feelings',
        )!;
        assert.equal(feelings45.rawScore, 8);
        assert.equal(feelings45.tScore, 45);
        assert.equal(feelings45.letter, 'P');

        const below45 = at45.map((a) =>
            a.questionId === 'pa1' ? { questionId: 'pa1', choiceId: 'c1' } : a,
        ); // raw 7 -> T 42.5
        const below45Result = calculate(env.pediatric, below45, emptyProfile);
        const feelings42 = below45Result.dimensions.find(
            (d) => d.id === 'feelings',
        )!;
        assert.equal(feelings42.rawScore, 7);
        assert.equal(feelings42.tScore, 42.5);
        assert.equal(feelings42.letter, 'L');

        // Fatigue official normBands: raw 12 -> T 55.0 -> Mild + D; raw 11 -> T 52.5 -> Within normal limits + E
        const energy55 = allTop.map((a) =>
            ['pf1', 'pf2', 'pf3', 'pf4'].includes(a.questionId)
                ? { questionId: a.questionId, choiceId: 'c3' } // 4 * 3 = 12 -> T 55.0
                : a,
        );
        const energy55Res = calculate(env.pediatric, energy55, emptyProfile);
        const e55 = energy55Res.dimensions.find((d) => d.id === 'energy')!;
        assert.equal(e55.tScore, 55);
        assert.equal(e55.letter, 'D');
        assert.equal(e55.normBand, 'Mild');

        const energy52 = energy55.map((a) =>
            a.questionId === 'pf1' ? { questionId: 'pf1', choiceId: 'c2' } : a,
        ); // raw 11 -> T 52.5
        const energy52Res = calculate(env.pediatric, energy52, emptyProfile);
        const e52 = energy52Res.dimensions.find((d) => d.id === 'energy')!;
        assert.equal(e52.tScore, 52.5);
        assert.equal(e52.letter, 'E');
        assert.equal(e52.normBand, 'Within normal limits');

        // Context hideScore propagates to contextDimensions and categories
        for (const ctxDim of topResult.contextDimensions) {
            assert.equal(ctxDim.hideScore, true);
            const cat = topResult.categories.find((c) => c.id === ctxDim.id)!;
            assert.equal(cat.hideScore, true);
        }
        assert.equal(topResult.methods?.rest, 'promis-sum-t@1');
        assert.equal(topResult.methods?.movement, 'weighted-mean@1');

        // Incomplete domain directly against calculator returns null T-score and letter
        const calc = resolveCalculator('promis-sum-t@1');
        const partialSelections = new Map(
            allTop
                .filter((a) => a.questionId !== 'w001c')
                .map((a) => [a.questionId, a.choiceId]),
        );
        const partialRest = calc.scoreDimension(
            env.pediatric,
            partialSelections,
            env.pediatric.rules.dimensions[0]!,
        );
        assert.equal(partialRest.tScore, null);
        assert.equal(partialRest.rawScore, null);
        assert.equal(partialRest.letter, null);
        assert.equal(partialRest.answered, 3);

        // displayQuestions preserves stem, allowNotSure, referenceId, citationText
        const displayed = displayQuestions(env.pediatric);
        assert.equal(displayed[0]!.stem, 'In the past 7 days...');
        assert.equal(displayed[0]!.allowNotSure, false);
        assert.equal(displayed[0]!.referenceId, 'pediatric-rest');
        assert.equal(
            displayed[0]!.citationText,
            'Sample pediatric rest attribution',
        );
    } finally {
        await env.cleanup();
    }
});

test('release and pair validators reject invalid methods, table mismatches, weights, not-sure on PROMIS, bad refs, and pair drift', async () => {
    const env = await createSyntheticPairWorkspace();
    try {
        assert.throws(() => resolveCalculator('unknown-method@9'));

        // Missing rawToT row (e.g., 4-19 table missing 19)
        const missingRow = structuredClone(env.pediatric);
        const restRule = missingRow.rules.dimensions[0]!;
        assert.equal(restRule.method, 'promis-sum-t@1');
        delete restRule.rawToT['19'];
        assert.throws(() => validateRelease(missingRow), /entries|missing/);

        // Extra rawToT row (e.g., 20 added to collapsed 4-19 table)
        const extraRow = structuredClone(env.pediatric);
        if (extraRow.rules.dimensions[0]!.method === 'promis-sum-t@1') {
            extraRow.rules.dimensions[0]!.rawToT['20'] = [82, 4];
        }
        assert.throws(() => validateRelease(extraRow), /entries/);

        // Custom weight on PROMIS question rejected
        const weighted = structuredClone(env.pediatric);
        weighted.questions.questions[0]!.weight = 2;
        assert.throws(() => validateRelease(weighted), /weights/);

        // allowNotSure true on PROMIS question rejected
        const withNotSure = structuredClone(env.pediatric);
        withNotSure.questions.questions[0]!.allowNotSure = true;
        assert.throws(() => validateRelease(withNotSure), /allowNotSure/);

        // PROMIS letters must keep the dimension's high letter
        const lostHigh = structuredClone(env.pediatric);
        if (lostHigh.rules.dimensions[0]!.method === 'promis-sum-t@1') {
            lostHigh.rules.dimensions[0]!.letters = ['S', 'X'];
        }
        assert.throws(() => validateRelease(lostHigh), /high letter "R"/);

        // Unknown referenceId rejected
        const badRef = structuredClone(env.pediatric);
        badRef.questions.questions[0]!.referenceId = 'missing-ref';
        assert.throws(() => validateRelease(badRef), /unknown reference/);

        // Pair equality check rejects mismatched forms.json
        const mismatchEnv = await createSyntheticPairWorkspace(
            'miru-weekly-mismatch',
            { mismatchForms: true },
        );
        try {
            await assert.rejects(
                () => loadReleaseTarget(mismatchEnv.root),
                /identical forms/,
            );
            assert.throws(
                () =>
                    validateReleasePair(
                        mismatchEnv.pediatric,
                        mismatchEnv.adult!,
                    ),
                /identical forms/,
            );
        } finally {
            await mismatchEnv.cleanup();
        }

        // Orphaned suffix fails fast
        const orphanEnv = await createSyntheticPairWorkspace(
            'miru-weekly-orphan',
            { omitAdult: true },
        );
        try {
            await assert.rejects(
                () => loadReleaseTarget(orphanEnv.root),
                /Incomplete age-routed release pair/,
            );
        } finally {
            await orphanEnv.cleanup();
        }
    } finally {
        await env.cleanup();
    }
});

test('MIRU_RELEASE_ID suffix routing, references, create-after-age-gate, retakes, and sample seeding work end-to-end', async () => {
    const env = await createSyntheticPairWorkspace('miru-weekly-pairtest');
    const prevEnv = process.env.MIRU_RELEASE_ID;
    try {
        // Test active.json fallback & MIRU_RELEASE_ID override
        delete process.env.MIRU_RELEASE_ID;
        assert.equal(await activeReleaseId(env.root), 'miru-weekly-pairtest');
        process.env.MIRU_RELEASE_ID = 'miru-weekly-pairtest-adult';
        assert.equal(
            await activeReleaseId(env.root),
            'miru-weekly-pairtest-adult',
        );
        const forcedSingle = await loadReleaseTarget(env.root);
        assert.equal(forcedSingle.kind, 'single');
        assert.equal(
            forcedSingle.release.manifest.releaseId,
            'miru-weekly-pairtest-adult',
        );

        // Switch to pair target via MIRU_RELEASE_ID
        process.env.MIRU_RELEASE_ID = 'miru-weekly-pairtest';
        const app = await createApp({
            root: env.root,
            now: () => new Date('2026-12-02T12:00:00Z'),
        });

        try {
            // Public catalog endpoint: references
            const refsRes = await app.inject({
                method: 'GET',
                url: '/api/v1/references',
            });
            assert.equal(refsRes.statusCode, 200);
            const refs = refsRes.json();
            assert.equal(refs.mode, 'pair');
            assert.equal(refs.groups.length, 2);
            assert.equal(
                refs.groups[0].releaseId,
                'miru-weekly-pairtest-pediatric',
            );
            assert.equal(
                refs.groups[1].releaseId,
                'miru-weekly-pairtest-adult',
            );

            // Guest without ageYears -> 400 VALIDATION with requiresAgeInput and zero sessions created
            const missingAge = await app.inject({
                method: 'POST',
                url: '/api/v1/checkins',
                payload: {},
            });
            assert.equal(missingAge.statusCode, 400);
            assert.equal(missingAge.json().error.requiresAgeInput, true);
            const guestCookie = cookieFrom(missingAge);

            // Guest age 12 -> rejected cleanly, zero sessions created
            const under13 = await app.inject({
                method: 'POST',
                url: '/api/v1/checkins',
                headers: { cookie: guestCookie },
                payload: { ageYears: 12 },
            });
            assert.equal(under13.statusCode, 400);
            assert.match(under13.json().error.message, /ages 13 and up/);

            // Verify zero check-ins persisted yet
            const stateBefore = JSON.parse(
                await readFile(join(env.root, '.data/state.json'), 'utf8'),
            );
            assert.equal(Object.keys(stateBefore.checkins).length, 0);

            // Guest age 15 -> creates pediatric session, ageYears never stored
            const teenStart = await app.inject({
                method: 'POST',
                url: '/api/v1/checkins',
                headers: { cookie: guestCookie },
                payload: { ageYears: 15 },
            });
            assert.equal(teenStart.statusCode, 200);
            assert.equal(
                teenStart.json().releaseId,
                'miru-weekly-pairtest-pediatric',
            );
            const stateAfterText = await readFile(
                join(env.root, '.data/state.json'),
                'utf8',
            );
            assert.ok(!stateAfterText.includes('ageYears'));

            // Repeat POST for same week reuses existing active draft without requiring ageYears
            const resumeDraft = await app.inject({
                method: 'POST',
                url: '/api/v1/checkins',
                headers: { cookie: guestCookie },
                payload: {},
            });
            assert.equal(resumeDraft.statusCode, 200);
            assert.equal(resumeDraft.json().id, teenStart.json().id);

            // Fresh guest age 22 -> adult session
            const adultStart = await app.inject({
                method: 'POST',
                url: '/api/v1/checkins',
                payload: { ageYears: 22 },
            });
            assert.equal(adultStart.statusCode, 200);
            assert.equal(
                adultStart.json().releaseId,
                'miru-weekly-pairtest-adult',
            );

            // Demo sign-in seeds sample weeks cleanly on pair + promis-sum-t@1
            const signIn = await app.inject({
                method: 'POST',
                url: '/api/v1/auth/preview',
                payload: { mode: 'first' },
            });
            assert.equal(signIn.statusCode, 200);
            const userCookie = cookieFrom(signIn);

            // Logged-in user without DOB gets requiresAgeInput
            const noDobStart = await app.inject({
                method: 'POST',
                url: '/api/v1/checkins',
                headers: { cookie: userCookie },
                payload: {},
            });
            assert.equal(noDobStart.statusCode, 400);
            assert.equal(noDobStart.json().error.requiresAgeInput, true);

            // Save adult DOB (age 25) -> auto-routes to adult without ageYears
            const profRes = await app.inject({
                method: 'GET',
                url: '/api/v1/profile',
                headers: { cookie: userCookie },
            });
            const rev = profRes.json().revision;
            const saveProf = await app.inject({
                method: 'PUT',
                url: '/api/v1/profile',
                headers: { cookie: userCookie },
                payload: {
                    expectedRevision: rev,
                    profile: {
                        ...emptyProfile,
                        displayName: 'Alex',
                        dateOfBirth: '2001-05-10',
                    },
                },
            });
            assert.equal(saveProf.statusCode, 200);

            const autoAdult = await app.inject({
                method: 'POST',
                url: '/api/v1/checkins',
                headers: { cookie: userCookie },
                payload: {},
            });
            assert.equal(autoAdult.statusCode, 200);
            assert.equal(
                autoAdult.json().releaseId,
                'miru-weekly-pairtest-adult',
            );

            // Past seeded pediatric sample is edit-locked under daily rules
            const historyRes = await app.inject({
                method: 'GET',
                url: '/api/v1/reflections',
                headers: { cookie: userCookie },
            });
            const samplePed = historyRes
                .json()
                .items.find(
                    (r: { result: { releaseId: string } }) =>
                        r.result.releaseId === 'miru-weekly-pairtest-pediatric',
                );
            assert.ok(samplePed);
            const lockedSampleRetake = await app.inject({
                method: 'POST',
                url: '/api/v1/checkins',
                headers: { cookie: userCookie },
                payload: { retakeId: samplePed.id },
            });
            assert.equal(lockedSampleRetake.statusCode, 403);
            assert.equal(lockedSampleRetake.json().error.editLocked, true);

            // Same-day retake of today's entry stays pinned to its original release even if DOB later changes
            const pedSession = await app.inject({
                method: 'POST',
                url: '/api/v1/checkins',
                headers: { cookie: userCookie },
                payload: {},
            });
            assert.equal(pedSession.statusCode, 200);
            const pedSessionJson = pedSession.json();
            const pedAnswers = pedSessionJson.questions.map(
                (q: { id: string; choices: Array<{ id: string }> }) => ({
                    questionId: q.id,
                    choiceId: q.choices[0]!.id,
                }),
            );
            const pedSub = await app.inject({
                method: 'POST',
                url: `/api/v1/checkins/${pedSessionJson.id}/submit`,
                headers: { cookie: userCookie },
                payload: {
                    answers: pedAnswers,
                    note: '',
                    expectedRevision: 0,
                    idempotencyKey: 'pair-pin-submit',
                },
            });
            assert.equal(pedSub.statusCode, 200);
            const pedSaved = await app.inject({
                method: 'POST',
                url: `/api/v1/checkins/${pedSessionJson.id}/save`,
                headers: { cookie: userCookie },
                payload: {
                    previewId: pedSub.json().previewId,
                    idempotencyKey: 'pair-pin-save',
                },
            });
            assert.equal(pedSaved.statusCode, 200);
            const retake = await app.inject({
                method: 'POST',
                url: '/api/v1/checkins',
                headers: { cookie: userCookie },
                payload: { retakeId: pedSaved.json().id },
            });
            assert.equal(retake.statusCode, 200);
            assert.equal(
                retake.json().releaseId,
                pedSaved.json().result.releaseId,
            );
        } finally {
            await app.close();
        }
    } finally {
        if (prevEnv === undefined) delete process.env.MIRU_RELEASE_ID;
        else process.env.MIRU_RELEASE_ID = prevEnv;
        await env.cleanup();
    }
});

test('GET /api/v1/references is empty-safe on miru-weekly-demo-7', async () => {
    const prevEnv = process.env.MIRU_RELEASE_ID;
    process.env.MIRU_RELEASE_ID = 'miru-weekly-demo-7';
    const root = await mkdtemp(join(testBase, 'demo7-refs-'));
    try {
        const app = await createApp({
            root: serverRoot,
            dataFile: join(root, 'state.json'),
        });
        try {
            const res = await app.inject({
                method: 'GET',
                url: '/api/v1/references',
            });
            assert.equal(res.statusCode, 200);
            const body = res.json();
            assert.equal(body.mode, 'single');
            assert.equal(body.groups.length, 1);
            assert.equal(body.groups[0].releaseId, 'miru-weekly-demo-7');
            assert.deepEqual(body.groups[0].entries, []);
        } finally {
            await app.close();
        }
    } finally {
        if (prevEnv === undefined) delete process.env.MIRU_RELEASE_ID;
        else process.env.MIRU_RELEASE_ID = prevEnv;
        await rm(root, { recursive: true, force: true });
    }
});

test('GET /api/v1/references serves a named release or pair and rejects unknown IDs', async () => {
    const prevEnv = process.env.MIRU_RELEASE_ID;
    delete process.env.MIRU_RELEASE_ID;
    const root = await mkdtemp(join(testBase, 'refs-by-release-'));
    try {
        const app = await createApp({
            root: serverRoot,
            dataFile: join(root, 'state.json'),
        });
        try {
            const get = (query: string) =>
                app.inject({
                    method: 'GET',
                    url: `/api/v1/references${query}`,
                });

            const active = (await get('')).json();
            assert.equal(active.mode, 'pair');
            assert.deepEqual(
                active.groups.map((g: { releaseId: string }) => g.releaseId),
                ['miru-weekly-v1-pediatric', 'miru-weekly-v1-adult'],
            );
            assert.equal(active.groups[0].placeholder, false);
            assert.equal(active.groups[1].placeholder, false);

            const demo8 = await get('?releaseId=miru-weekly-demo-8');
            assert.equal(demo8.statusCode, 200);
            assert.equal(demo8.json().mode, 'single');
            assert.equal(
                demo8.json().groups[0].releaseId,
                'miru-weekly-demo-8',
            );
            assert.equal(demo8.json().groups[0].placeholder, true);

            const adult = await get('?releaseId=miru-weekly-v1-adult');
            assert.equal(adult.statusCode, 200);
            assert.equal(adult.json().mode, 'single');
            assert.equal(
                adult.json().groups[0].releaseId,
                'miru-weekly-v1-adult',
            );
            assert.equal(adult.json().groups[0].placeholder, false);
            assert.ok(
                adult
                    .json()
                    .groups[0].entries.some(
                        (e: { id: string }) => e.id === 'promis-adult-dep-4a',
                    ),
            );

            const pair = await get('?releaseId=miru-weekly-v1');
            assert.equal(pair.statusCode, 200);
            assert.equal(pair.json().mode, 'pair');
            assert.deepEqual(
                pair
                    .json()
                    .groups.map((g: { releaseId: string }) => g.releaseId),
                ['miru-weekly-v1-pediatric', 'miru-weekly-v1-adult'],
            );

            const legacy = await get('?releaseId=miru-weekly-demo-7');
            assert.equal(legacy.statusCode, 200);
            assert.deepEqual(legacy.json().groups[0].entries, []);

            for (const id of ['miru-weekly-missing', '..%2Fsecrets', 'Bad']) {
                const missing = await get(`?releaseId=${id}`);
                assert.equal(missing.statusCode, 404, id);
                assert.equal(missing.json().error.code, 'NOT_FOUND');
            }
        } finally {
            await app.close();
        }
    } finally {
        if (prevEnv === undefined) delete process.env.MIRU_RELEASE_ID;
        else process.env.MIRU_RELEASE_ID = prevEnv;
        await rm(root, { recursive: true, force: true });
    }
});
