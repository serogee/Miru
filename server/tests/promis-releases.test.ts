import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { emptyProfile } from '../../shared/contracts.ts';
import { orientedTScore } from '../../shared/dimensions.ts';
import { buildPayload } from '../src/ai.ts';
import { calculate } from '../src/assessment.ts';
import { loadRelease, loadReleaseTarget } from '../src/config.ts';
import type { PromisSumTDimensionRule } from '../src/model.ts';
import { createApp } from '../src/server.ts';

const serverRoot = join(import.meta.dirname, '..');
const testBase = resolve(serverRoot, '../.local/backend-tests');

function expectPromisRule(rule: unknown, id: string): PromisSumTDimensionRule {
    const dim = rule as PromisSumTDimensionRule;
    assert.equal(dim.id, id);
    assert.equal(dim.method, 'promis-sum-t@1');
    return dim;
}

test('miru-weekly-v1 is the active default pair while miru-weekly-demo-8 remains loadable by ID', async () => {
    const previous = process.env.MIRU_RELEASE_ID;
    delete process.env.MIRU_RELEASE_ID;
    try {
        const defaultTarget = await loadReleaseTarget(serverRoot);
        assert.equal(defaultTarget.kind, 'pair');
        assert.equal(defaultTarget.id, 'miru-weekly-v1');
        assert.equal(
            defaultTarget.pediatric.manifest.releaseId,
            'miru-weekly-v1-pediatric',
        );
        assert.equal(
            defaultTarget.adult.manifest.releaseId,
            'miru-weekly-v1-adult',
        );

        const target = await loadReleaseTarget(
            serverRoot,
            'miru-weekly-demo-8',
        );
        assert.equal(target.kind, 'single');
        const { release } = target;
        assert.equal(release.manifest.releaseId, 'miru-weekly-demo-8');
        assert.equal(release.questions.schemaVersion, 3);
        assert.equal(release.questions.questions.length, 28);
        const coreIds = new Set(['rest', 'feelings', 'pressure', 'energy']);
        for (const q of release.questions.questions) {
            if (coreIds.has(q.categoryId)) {
                assert.equal(q.allowNotSure, false);
                assert.equal(
                    q.choices.some((c) => c.kind === 'not-sure'),
                    false,
                );
                assert.ok(q.stem);
                assert.ok(q.referenceId);
                assert.ok(q.citationText);
            } else {
                assert.equal(q.allowNotSure, true);
                assert.equal(
                    q.choices.some((c) => c.kind === 'not-sure'),
                    true,
                );
            }
        }
        assert.equal(release.context?.hideScore, true);
        assert.equal(release.references?.placeholder, true);
        assert.equal(release.references?.entries.length, 4);

        const answers = release.questions.questions.map((q) => ({
            questionId: q.id,
            choiceId: q.choices[2]!.id,
        }));
        const result = calculate(release, answers, emptyProfile);
        assert.equal(result.status, 'complete');
        for (const dim of result.dimensions) {
            assert.equal(typeof dim.percentage, 'number');
            assert.equal(dim.tScore, undefined);
            assert.equal(dim.hideScore, undefined);
        }
        for (const ctx of result.contextDimensions) {
            assert.equal(ctx.hideScore, true);
        }
    } finally {
        if (previous !== undefined) process.env.MIRU_RELEASE_ID = previous;
    }
});

test('miru-weekly-v1 pediatric and adult releases match exact PROMIS item IDs, stems, collapsed scores, and full raw-to-T tables', async () => {
    const target = await loadReleaseTarget(serverRoot, 'miru-weekly-v1');
    assert.equal(target.kind, 'pair');
    const { pediatric, adult } = target;
    assert.equal(pediatric.manifest.releaseId, 'miru-weekly-v1-pediatric');
    assert.equal(adult.manifest.releaseId, 'miru-weekly-v1-adult');

    for (const key of ['forms', 'bodyRules', 'reference'] as const) {
        assert.equal(
            pediatric.manifest.documents[key]!.sha256,
            adult.manifest.documents[key]!.sha256,
        );
    }

    // All 28 questions on both v1 releases are required (no Not sure)
    for (const release of [pediatric, adult]) {
        assert.equal(release.questions.schemaVersion, 3);
        assert.equal(release.questions.questions.length, 28);
        assert.equal(release.context?.hideScore, true);
        assert.equal(release.references?.placeholder, false);
        for (const q of release.questions.questions) {
            assert.equal(q.allowNotSure, false);
            assert.equal(
                q.choices.some((c) => c.kind === 'not-sure'),
                false,
            );
        }
    }

    // Recall stems match each instrument PDF exactly, including its ellipsis
    const stemOf = (release: typeof pediatric, ids: string[]) =>
        ids.map(
            (id) => release.questions.questions.find((q) => q.id === id)!.stem,
        );
    const pediatricCore = pediatric.rules.dimensions.flatMap(
        (d) => d.questionIds,
    );
    assert.equal(pediatricCore.length, 16);
    assert.deepEqual(
        new Set(stemOf(pediatric, pediatricCore)),
        new Set(['In the past 7 days…']),
    );
    const expectedAdultStems: Record<string, string> = {
        Sleep10: 'In the past 7 days...',
        Sleep25: 'In the past 7 days...',
        Sleep27: 'In the past 7 days...',
        Sleep6: 'In the past 7 days...',
        EDDEP04: 'In the past 7 days...',
        EDDEP06: 'In the past 7 days...',
        EDDEP29: 'In the past 7 days...',
        EDDEP41: 'In the past 7 days...',
        EDANX01: 'In the past 7 days…',
        EDANX40: 'In the past 7 days…',
        EDANX41: 'In the past 7 days…',
        EDANX53: 'In the past 7 days…',
        HI7: 'During the past 7 days…',
        AN3: 'During the past 7 days…',
        FATEXP41: 'In the past 7 days…',
        FATEXP40: 'In the past 7 days…',
    };
    assert.deepEqual(
        Object.fromEntries(
            Object.keys(expectedAdultStems).map((id) => [
                id,
                stemOf(adult, [id])[0],
            ]),
        ),
        expectedAdultStems,
    );
    for (const release of [pediatric, adult]) {
        assert.equal(release.questions.version, '1.0.1');
    }

    // Pediatric items & tables
    const pedRest = expectPromisRule(pediatric.rules.dimensions[0], 'rest');
    assert.deepEqual(pedRest.questionIds, [
        'w001c',
        'w011c',
        'w028c',
        'w029c_r',
    ]);
    assert.equal(pedRest.direction, 'higher-worse');
    assert.equal(pedRest.letterCut, 55);
    assert.deepEqual(pedRest.letters, ['R', 'S']);
    assert.deepEqual(
        pedRest.normBands.map((b) => [b.min, b.max, b.label]),
        [
            [null, 54, 'Within normal limits'],
            [54, 59, 'Mild'],
            [59, 65, 'Moderate'],
            [65, null, 'Severe'],
        ],
    );
    assert.deepEqual(
        pediatric.questions.questions
            .find((q) => q.id === 'w029c_r')!
            .choices.map((c) => c.score),
        [1, 2, 3, 4, 4],
    );
    assert.deepEqual(pedRest.rawToT, {
        '4': [38.3, 6.0],
        '5': [44.7, 4.1],
        '6': [47.8, 3.7],
        '7': [50.6, 3.1],
        '8': [52.9, 2.9],
        '9': [55.1, 2.8],
        '10': [57.2, 2.8],
        '11': [59.5, 2.9],
        '12': [61.9, 2.9],
        '13': [64.1, 3.0],
        '14': [66.1, 3.1],
        '15': [68.4, 3.0],
        '16': [70.7, 3.0],
        '17': [73.0, 3.1],
        '18': [75.7, 3.3],
        '19': [79.6, 3.9],
    });

    const pedFeelings = expectPromisRule(
        pediatric.rules.dimensions[1],
        'feelings',
    );
    assert.deepEqual(pedFeelings.questionIds, [
        'SWB_P_027R1',
        'SWB_P_025R1',
        'SWB_P_026R1',
        'SWB_P_029R1',
    ]);
    assert.equal(pedFeelings.direction, 'higher-better');
    assert.equal(pedFeelings.letterCut, 45);
    assert.deepEqual(pedFeelings.letters, ['L', 'P']);
    assert.deepEqual(
        pedFeelings.normBands.map((b) => [b.min, b.max, b.label]),
        [
            [null, 30, 'Very low'],
            [30, 40, 'Low'],
            [40, 60, 'Average'],
            [60, 70, 'High'],
            [70, null, 'Very high'],
        ],
    );
    assert.deepEqual(pedFeelings.rawToT, {
        '4': [22.0, 3.6],
        '5': [25.7, 2.7],
        '6': [28.0, 2.5],
        '7': [30.0, 2.5],
        '8': [31.8, 2.4],
        '9': [33.6, 2.5],
        '10': [35.4, 2.5],
        '11': [37.4, 2.5],
        '12': [39.5, 2.5],
        '13': [41.6, 2.5],
        '14': [43.8, 2.6],
        '15': [46.2, 2.6],
        '16': [48.7, 2.7],
        '17': [51.2, 2.6],
        '18': [53.8, 2.6],
        '19': [56.8, 3.0],
        '20': [63.0, 5.3],
    });

    const pedPressure = expectPromisRule(
        pediatric.rules.dimensions[2],
        'pressure',
    );
    assert.deepEqual(pedPressure.questionIds, [
        'EOS_P_011R1',
        'EOS_P_064R1',
        'EOS_P_067R1',
        'EOS_P_112R1',
    ]);
    assert.equal(pedPressure.direction, 'higher-worse');
    assert.equal(pedPressure.letterCut, 55);
    assert.deepEqual(pedPressure.letters, ['C', 'T']);
    assert.deepEqual(
        pedPressure.normBands.map((b) => [b.min, b.max, b.label]),
        [
            [null, 30, 'Very low'],
            [30, 40, 'Low'],
            [40, 60, 'Average'],
            [60, 70, 'High'],
            [70, null, 'Very high'],
        ],
    );
    assert.deepEqual(pedPressure.rawToT, {
        '4': [39.5, 6.2],
        '5': [46.2, 4.2],
        '6': [49.4, 3.8],
        '7': [52.0, 3.4],
        '8': [54.2, 3.2],
        '9': [56.2, 3.1],
        '10': [58.0, 3.1],
        '11': [59.8, 3.1],
        '12': [61.6, 3.1],
        '13': [63.3, 3.1],
        '14': [65.0, 3.1],
        '15': [66.8, 3.1],
        '16': [68.5, 3.1],
        '17': [70.4, 3.1],
        '18': [72.4, 3.2],
        '19': [74.8, 3.3],
        '20': [78.4, 4.0],
    });

    const pedEnergy = expectPromisRule(pediatric.rules.dimensions[3], 'energy');
    assert.deepEqual(pedEnergy.questionIds, [
        '4239aR2r',
        '2876R1r',
        '4241R2r',
        '4196R1r',
    ]);
    assert.equal(pedEnergy.direction, 'higher-worse');
    assert.equal(pedEnergy.letterCut, 55);
    assert.deepEqual(pedEnergy.letters, ['E', 'D']);
    assert.equal(pedEnergy.normBands.length, 4);
    assert.deepEqual(pedEnergy.rawToT, {
        '4': [42.6, 6.6],
        '5': [50.9, 3.5],
        '6': [53.6, 3.1],
        '7': [55.7, 2.8],
        '8': [57.5, 2.6],
        '9': [59.1, 2.6],
        '10': [60.7, 2.6],
        '11': [62.2, 2.6],
        '12': [63.7, 2.6],
        '13': [65.2, 2.6],
        '14': [66.7, 2.5],
        '15': [68.2, 2.5],
        '16': [69.7, 2.5],
        '17': [71.3, 2.6],
        '18': [73.1, 2.7],
        '19': [75.2, 2.9],
        '20': [79.0, 3.7],
    });

    const adultFourBands = [
        [null, 55, 'Within normal limits'],
        [55, 60, 'Mild'],
        [60, 70, 'Moderate'],
        [70, null, 'Severe'],
    ];

    // Adult items & tables
    const adultRest = expectPromisRule(adult.rules.dimensions[0], 'rest');
    assert.deepEqual(adultRest.questionIds, [
        'Sleep10',
        'Sleep25',
        'Sleep27',
        'Sleep6',
    ]);
    assert.equal(adultRest.letterCut, 55);
    assert.deepEqual(adultRest.letters, ['R', 'S']);
    assert.deepEqual(
        adultRest.normBands.map((b) => [b.min, b.max, b.label]),
        adultFourBands,
    );
    assert.deepEqual(adultRest.rawToT, {
        '4': [36.2, 6.2],
        '5': [42.4, 4.6],
        '6': [47.1, 3.6],
        '7': [50.1, 3.3],
        '8': [52.7, 3.1],
        '9': [54.8, 3.0],
        '10': [56.7, 2.9],
        '11': [58.6, 2.9],
        '12': [60.5, 2.8],
        '13': [62.3, 2.7],
        '14': [64.0, 2.7],
        '15': [65.8, 2.7],
        '16': [67.6, 2.7],
        '17': [69.4, 2.7],
        '18': [71.5, 2.8],
        '19': [74.0, 3.1],
        '20': [77.7, 3.8],
    });

    const adultFeelings = expectPromisRule(
        adult.rules.dimensions[1],
        'feelings',
    );
    assert.deepEqual(adultFeelings.questionIds, [
        'EDDEP04',
        'EDDEP06',
        'EDDEP29',
        'EDDEP41',
    ]);
    assert.equal(adultFeelings.direction, 'higher-worse');
    assert.equal(adultFeelings.letterCut, 55);
    assert.deepEqual(adultFeelings.letters, ['P', 'L']);
    assert.deepEqual(
        adultFeelings.normBands.map((b) => [b.min, b.max, b.label]),
        adultFourBands,
    );
    assert.deepEqual(adultFeelings.rawToT, {
        '4': [41.0, 6.2],
        '5': [49.0, 3.2],
        '6': [51.8, 2.7],
        '7': [53.9, 2.4],
        '8': [55.7, 2.3],
        '9': [57.3, 2.3],
        '10': [58.9, 2.3],
        '11': [60.5, 2.3],
        '12': [62.2, 2.3],
        '13': [63.9, 2.3],
        '14': [65.7, 2.3],
        '15': [67.5, 2.3],
        '16': [69.4, 2.3],
        '17': [71.2, 2.4],
        '18': [73.3, 2.4],
        '19': [75.7, 2.6],
        '20': [79.4, 2.6],
    });

    const adultPressure = expectPromisRule(
        adult.rules.dimensions[2],
        'pressure',
    );
    assert.deepEqual(adultPressure.questionIds, [
        'EDANX01',
        'EDANX40',
        'EDANX41',
        'EDANX53',
    ]);
    assert.equal(adultPressure.letterCut, 55);
    assert.deepEqual(adultPressure.letters, ['C', 'T']);
    assert.deepEqual(
        adultPressure.normBands.map((b) => [b.min, b.max, b.label]),
        adultFourBands,
    );
    assert.deepEqual(adultPressure.rawToT, {
        '4': [40.3, 6.1],
        '5': [48.0, 3.6],
        '6': [51.2, 3.1],
        '7': [53.7, 2.8],
        '8': [55.8, 2.7],
        '9': [57.7, 2.6],
        '10': [59.5, 2.6],
        '11': [61.4, 2.6],
        '12': [63.4, 2.6],
        '13': [65.3, 2.7],
        '14': [67.3, 2.7],
        '15': [69.3, 2.7],
        '16': [71.2, 2.7],
        '17': [73.3, 2.7],
        '18': [75.4, 2.7],
        '19': [77.9, 2.9],
        '20': [81.6, 3.7],
    });

    const adultEnergy = expectPromisRule(adult.rules.dimensions[3], 'energy');
    assert.deepEqual(adultEnergy.questionIds, [
        'HI7',
        'AN3',
        'FATEXP41',
        'FATEXP40',
    ]);
    assert.equal(adultEnergy.letterCut, 55);
    assert.deepEqual(adultEnergy.letters, ['E', 'D']);
    assert.equal(adultEnergy.normBands.length, 4);
    assert.equal(
        adult.questions.questions.find((q) => q.id === 'HI7')!.stem,
        'During the past 7 days…',
    );
    assert.equal(
        adult.questions.questions.find((q) => q.id === 'AN3')!.stem,
        'During the past 7 days…',
    );
    assert.equal(
        adult.questions.questions.find((q) => q.id === 'FATEXP41')!.stem,
        'In the past 7 days…',
    );
    assert.equal(
        adult.questions.questions.find((q) => q.id === 'FATEXP40')!.stem,
        'In the past 7 days…',
    );
    assert.deepEqual(adultEnergy.rawToT, {
        '4': [33.7, 4.9],
        '5': [39.7, 3.1],
        '6': [43.1, 2.7],
        '7': [46.0, 2.6],
        '8': [48.6, 2.5],
        '9': [51.0, 2.5],
        '10': [53.1, 2.4],
        '11': [55.1, 2.4],
        '12': [57.0, 2.3],
        '13': [58.8, 2.3],
        '14': [60.7, 2.3],
        '15': [62.7, 2.4],
        '16': [64.6, 2.4],
        '17': [66.7, 2.4],
        '18': [69.0, 2.5],
        '19': [71.6, 2.7],
        '20': [75.8, 3.9],
    });
    for (const release of [pediatric, adult]) {
        assert.ok(
            release.references!.entries.every(
                (entry) =>
                    entry.url ===
                    'https://healthmeasures.net/select-measures/measure-library/',
            ),
        );
        assert.ok(
            release.references!.scoringNotes.some((note) =>
                note.includes(
                    'non-commercial use, including academic demonstration',
                ),
            ),
        );
    }
});

test('PROMIS v1 scoring applies 55/45 letterCut, collapsed w029c_r top score, and age-specific HealthMeasures normBands', async () => {
    const pediatric = await loadRelease(serverRoot, 'miru-weekly-v1-pediatric');
    const adult = await loadRelease(serverRoot, 'miru-weekly-v1-adult');

    // Pediatric: all max choices -> Rest raw=19 (79.6 -> S, Severe), Feelings raw=20 (63.0 -> P, High), Pressure raw=20 (78.4 -> T, Very high), Energy raw=20 (79.0 -> D, Severe)
    const pedAllMax = pediatric.questions.questions.map((q) => ({
        questionId: q.id,
        choiceId: q.choices.at(-1)!.id,
    }));
    const pedRes = calculate(pediatric, pedAllMax, emptyProfile);
    assert.equal(pedRes.code, 'SPTD');
    assert.equal(pedRes.dimensions[0]!.rawScore, 19);
    assert.equal(pedRes.dimensions[0]!.tScore, 79.6);
    assert.equal(pedRes.dimensions[0]!.normBand, 'Severe');
    assert.equal(pedRes.dimensions[1]!.tScore, 63.0);
    assert.equal(pedRes.dimensions[1]!.letter, 'P');
    assert.equal(pedRes.dimensions[1]!.normBand, 'High');
    assert.equal(pedRes.dimensions[2]!.tScore, 78.4);
    assert.equal(pedRes.dimensions[2]!.normBand, 'Very high');
    assert.equal(pedRes.dimensions[3]!.tScore, 79.0);
    assert.equal(pedRes.dimensions[3]!.normBand, 'Severe');

    // Pediatric Rest uses pediatric-specific 54/59/65 SRI cut points (raw=14 -> T 66.1 -> Severe, whereas adult would be Moderate)
    const pedRestChoices = (scores: [number, number, number, number]) => {
        const map = new Map(
            ['w001c', 'w011c', 'w028c', 'w029c_r'].map((id, idx) => [
                id,
                scores[idx]!,
            ]),
        );
        return pediatric.questions.questions.map((q) => ({
            questionId: q.id,
            choiceId: q.choices[(map.get(q.id) ?? 1) - 1]!.id,
        }));
    };
    assert.equal(
        calculate(pediatric, pedRestChoices([2, 2, 2, 2]), emptyProfile)
            .dimensions[0]!.normBand,
        'Within normal limits',
    );
    assert.equal(
        calculate(pediatric, pedRestChoices([3, 2, 2, 2]), emptyProfile)
            .dimensions[0]!.normBand,
        'Mild',
    );
    assert.equal(
        calculate(pediatric, pedRestChoices([3, 3, 3, 2]), emptyProfile)
            .dimensions[0]!.normBand,
        'Moderate',
    );
    assert.equal(
        calculate(pediatric, pedRestChoices([4, 4, 3, 3]), emptyProfile)
            .dimensions[0]!.normBand,
        'Severe',
    );

    // Adult: all min choices -> Rest 36.2 (R), Feelings 41.0 (P), Pressure 40.3 (C), Energy 33.7 (E), all Within normal limits
    const adultAllMin = adult.questions.questions.map((q) => ({
        questionId: q.id,
        choiceId: q.choices[0]!.id,
    }));
    const adultRes = calculate(adult, adultAllMin, emptyProfile);
    assert.equal(adultRes.code, 'RPCE');
    assert.equal(adultRes.dimensions[0]!.normBand, 'Within normal limits');
    assert.equal(adultRes.dimensions[1]!.tScore, 41.0);
    assert.equal(adultRes.dimensions[1]!.letter, 'P');
    assert.equal(adultRes.dimensions[1]!.normBand, 'Within normal limits');
    assert.equal(adultRes.dimensions[2]!.normBand, 'Within normal limits');
    assert.equal(adultRes.dimensions[3]!.tScore, 33.7);
    assert.equal(adultRes.dimensions[3]!.normBand, 'Within normal limits');
});

test('PROMIS v1 evaluates letter and normBand on Math.round(tScore) and emits nearCut within 1 SE', async () => {
    const pediatric = await loadRelease(serverRoot, 'miru-weekly-v1-pediatric');
    const adult = await loadRelease(serverRoot, 'miru-weekly-v1-adult');

    const answersWithDimRaw = (
        release: typeof pediatric,
        dimId: string,
        rawSum: number,
    ) => {
        const rule = release.rules.dimensions.find((d) => d.id === dimId)!;
        const perQuestion: number[] = [];
        let remaining = rawSum - rule.questionIds.length;
        for (let i = 0; i < rule.questionIds.length; i++) {
            const q = release.questions.questions.find(
                (item) => item.id === rule.questionIds[i],
            )!;
            const maxScore = Math.max(...q.choices.map((c) => c.score ?? 1));
            const add = Math.min(maxScore - 1, remaining);
            perQuestion.push(1 + add);
            remaining -= add;
        }
        assert.equal(remaining, 0);
        const byId = new Map(
            rule.questionIds.map((id, idx) => [id, perQuestion[idx]!]),
        );
        return release.questions.questions.map((q) => {
            const desiredScore = byId.get(q.id);
            const choice =
                desiredScore === undefined
                    ? q.choices[0]!
                    : q.choices.find((c) => c.score === desiredScore)!;
            return { questionId: q.id, choiceId: choice.id };
        });
    };

    // All 6 rounded-vs-unrounded boundary cases across pediatric and adult scales:
    // 1. Pediatric Feelings raw=12 -> T 39.5 (rounds to 40 -> Average, not Low)
    const pedFeel12 = calculate(
        pediatric,
        answersWithDimRaw(pediatric, 'feelings', 12),
        emptyProfile,
    ).dimensions[1]!;
    assert.equal(pedFeel12.tScore, 39.5);
    assert.equal(pedFeel12.normBand, 'Average');
    assert.equal(pedFeel12.letter, 'L');
    assert.equal(pedFeel12.nearCut, false);

    // 2. Pediatric Pressure raw=4 -> T 39.5 (rounds to 40 -> Average) & raw=11 -> T 59.8 (rounds to 60 -> High)
    const pedPres4 = calculate(
        pediatric,
        answersWithDimRaw(pediatric, 'pressure', 4),
        emptyProfile,
    ).dimensions[2]!;
    assert.equal(pedPres4.tScore, 39.5);
    assert.equal(pedPres4.normBand, 'Average');
    const pedPres11 = calculate(
        pediatric,
        answersWithDimRaw(pediatric, 'pressure', 11),
        emptyProfile,
    ).dimensions[2]!;
    assert.equal(pedPres11.tScore, 59.8);
    assert.equal(pedPres11.normBand, 'High');

    // 3. Pediatric Energy raw=16 -> T 69.7 (rounds to 70 -> Severe)
    const pedEnergy16 = calculate(
        pediatric,
        answersWithDimRaw(pediatric, 'energy', 16),
        emptyProfile,
    ).dimensions[3]!;
    assert.equal(pedEnergy16.tScore, 69.7);
    assert.equal(pedEnergy16.normBand, 'Severe');

    // 4. Adult Rest raw=9 -> T 54.8 (rounds to 55 -> letter S and Mild, not R / Within normal limits)
    const adultRest9 = calculate(
        adult,
        answersWithDimRaw(adult, 'rest', 9),
        emptyProfile,
    ).dimensions[0]!;
    assert.equal(adultRest9.tScore, 54.8);
    assert.equal(adultRest9.letter, 'S');
    assert.equal(adultRest9.normBand, 'Mild');
    assert.equal(adultRest9.nearCut, true);

    // 5. Adult Pressure raw=10 -> T 59.5 (rounds to 60 -> Moderate, not Mild)
    const adultPres10 = calculate(
        adult,
        answersWithDimRaw(adult, 'pressure', 10),
        emptyProfile,
    ).dimensions[2]!;
    assert.equal(adultPres10.tScore, 59.5);
    assert.equal(adultPres10.normBand, 'Moderate');
    assert.equal(adultPres10.nearCut, false);

    // 6. nearCut is true when |tScore - letterCut| <= standardError and false outside
    const pedRest8 = calculate(
        pediatric,
        answersWithDimRaw(pediatric, 'rest', 8),
        emptyProfile,
    ).dimensions[0]!;
    assert.equal(pedRest8.tScore, 52.9);
    assert.equal(pedRest8.standardError, 2.9);
    assert.equal(pedRest8.nearCut, true); // |52.9 - 55| = 2.1 <= 2.9

    const pedRest7 = calculate(
        pediatric,
        answersWithDimRaw(pediatric, 'rest', 7),
        emptyProfile,
    ).dimensions[0]!;
    assert.equal(pedRest7.tScore, 50.6);
    assert.equal(pedRest7.standardError, 3.1);
    assert.equal(pedRest7.nearCut, false); // |50.6 - 55| = 4.4 > 3.1
});

test('PROMIS v1 dimensions record orientation and AI bands follow it', async () => {
    const pediatric = await loadRelease(serverRoot, 'miru-weekly-v1-pediatric');
    const adult = await loadRelease(serverRoot, 'miru-weekly-v1-adult');
    const allChoices = (release: typeof pediatric, pick: 'first' | 'last') =>
        release.questions.questions.map((q) => ({
            questionId: q.id,
            choiceId: (pick === 'first' ? q.choices[0] : q.choices.at(-1))!.id,
        }));

    const pedMax = calculate(
        pediatric,
        allChoices(pediatric, 'last'),
        emptyProfile,
    );
    assert.deepEqual(
        pedMax.dimensions.map((d) => [d.id, d.orientation]),
        [
            ['rest', 'low'],
            ['feelings', 'high'],
            ['pressure', 'high'],
            ['energy', 'low'],
        ],
    );
    assert.equal(orientedTScore(79.6, 'low'), 100 - 79.6);
    assert.deepEqual(buildPayload({ result: pedMax } as never).bands, [
        { id: 'rest', band: 'low' },
        { id: 'feelings', band: 'high' },
        { id: 'pressure', band: 'high' },
        { id: 'energy', band: 'low' },
    ]);

    const adultMax = calculate(adult, allChoices(adult, 'last'), emptyProfile);
    assert.deepEqual(
        adultMax.dimensions.map((d) => [d.id, d.orientation]),
        [
            ['rest', 'low'],
            ['feelings', 'low'],
            ['pressure', 'high'],
            ['energy', 'low'],
        ],
    );
    assert.deepEqual(buildPayload({ result: adultMax } as never).bands, [
        { id: 'rest', band: 'low' },
        { id: 'feelings', band: 'low' },
        { id: 'pressure', band: 'high' },
        { id: 'energy', band: 'low' },
    ]);

    const adultMin = calculate(adult, allChoices(adult, 'first'), emptyProfile);
    assert.deepEqual(buildPayload({ result: adultMin } as never).bands, [
        { id: 'rest', band: 'high' },
        { id: 'feelings', band: 'high' },
        { id: 'pressure', band: 'low' },
        { id: 'energy', band: 'high' },
    ]);
    assert.ok(
        adultMin.categories
            .filter((c) => typeof c.tScore === 'number')
            .every((c) => c.orientation),
    );
});

test('MIRU_RELEASE_ID=miru-weekly-v1 routes 13-17 to pediatric, 18+ to adult, and serves paired /references', async () => {
    const previous = process.env.MIRU_RELEASE_ID;
    process.env.MIRU_RELEASE_ID = 'miru-weekly-v1';
    await mkdir(testBase, { recursive: true });
    const tmp = await mkdtemp(join(testBase, 'promis-v1-routes-'));
    const app = await createApp({
        root: serverRoot,
        dataFile: join(tmp, 'state.json'),
    });
    try {
        const cfg = await app.inject({
            method: 'GET',
            url: '/api/v1/checkin-config',
        });
        assert.equal(cfg.statusCode, 404);

        const refs = await app.inject({
            method: 'GET',
            url: '/api/v1/references',
        });
        assert.equal(refs.statusCode, 200);
        const refsBody = refs.json();
        assert.equal(refsBody.mode, 'pair');
        assert.equal(refsBody.groups.length, 2);
        assert.equal(refsBody.groups[0].releaseId, 'miru-weekly-v1-pediatric');
        assert.equal(refsBody.groups[1].releaseId, 'miru-weekly-v1-adult');

        const missingAge = await app.inject({
            method: 'POST',
            url: '/api/v1/checkins',
            payload: {},
        });
        assert.equal(missingAge.statusCode, 400);
        assert.equal(missingAge.json().error.requiresAgeInput, true);

        const teen = await app.inject({
            method: 'POST',
            url: '/api/v1/checkins',
            payload: { ageYears: 15 },
        });
        assert.equal(teen.statusCode, 200);
        assert.equal(teen.json().releaseId, 'miru-weekly-v1-pediatric');

        const adult = await app.inject({
            method: 'POST',
            url: '/api/v1/checkins',
            payload: { ageYears: 24 },
        });
        assert.equal(adult.statusCode, 200);
        assert.equal(adult.json().releaseId, 'miru-weekly-v1-adult');
    } finally {
        await app.close();
        await rm(tmp, { recursive: true, force: true });
        if (previous === undefined) delete process.env.MIRU_RELEASE_ID;
        else process.env.MIRU_RELEASE_ID = previous;
    }
});

test('each draft with a published release holds the same documents', async () => {
    const drafts = join(serverRoot, 'config/drafts');
    const releases = join(serverRoot, 'config/releases');
    const published = new Set(await readdir(releases));
    const readJson = async (path: string) =>
        JSON.parse(await readFile(path, 'utf8')) as unknown;
    const compared: string[] = [];
    for (const id of (await readdir(drafts)).sort()) {
        if (!published.has(id)) continue;
        const draftManifest = (await readJson(
            join(drafts, id, 'manifest.json'),
        )) as {
            releaseId: string;
            documents: Record<string, { file: string }>;
        };
        const releaseManifest = (await readJson(
            join(releases, id, 'manifest.json'),
        )) as typeof draftManifest;
        assert.equal(draftManifest.releaseId, id);
        assert.deepEqual(
            Object.keys(draftManifest.documents).sort(),
            Object.keys(releaseManifest.documents).sort(),
            `${id} documents`,
        );
        for (const [key, entry] of Object.entries(releaseManifest.documents)) {
            assert.equal(draftManifest.documents[key].file, entry.file);
            assert.deepEqual(
                await readJson(join(drafts, id, entry.file)),
                await readJson(join(releases, id, entry.file)),
                `${id}/${entry.file} differs from its published release`,
            );
        }
        compared.push(id);
    }
    for (const id of [
        'miru-weekly-demo-8',
        'miru-weekly-v1-pediatric',
        'miru-weekly-v1-adult',
    ]) {
        assert.ok(compared.includes(id), `${id} has a draft`);
    }
});

test('PROMIS text and JSON exports report rounded T-scores, SE, normBand, and methods without bare Mimu letters or Unresolved', async () => {
    const previous = process.env.MIRU_RELEASE_ID;
    process.env.MIRU_RELEASE_ID = 'miru-weekly-v1';
    await mkdir(testBase, { recursive: true });
    const tmp = await mkdtemp(join(testBase, 'promis-v1-export-'));
    const app = await createApp({
        root: serverRoot,
        dataFile: join(tmp, 'state.json'),
    });
    try {
        for (const { ageYears, expectedLines } of [
            {
                ageYears: 16,
                expectedLines: [
                    'Rest: T 80 (SE 4, Severe) (4/4)',
                    'Feelings: T 63 (SE 5, High) (4/4)',
                    'Pressure: T 78 (SE 4, Very high) (4/4)',
                    'Energy: T 79 (SE 4, Severe) (4/4)',
                ],
            },
            {
                ageYears: 24,
                expectedLines: [
                    'Rest: T 78 (SE 4, Severe) (4/4)',
                    'Feelings: T 79 (SE 3, Severe) (4/4)',
                    'Pressure: T 82 (SE 4, Severe) (4/4)',
                    'Energy: T 76 (SE 4, Severe) (4/4)',
                ],
            },
        ]) {
            const started = await app.inject({
                method: 'POST',
                url: '/api/v1/checkins',
                payload: { ageYears },
            });
            assert.equal(started.statusCode, 200);
            const session = started.json();
            const cookie = started.headers['set-cookie'];
            const headers = cookie
                ? {
                      cookie: Array.isArray(cookie)
                          ? cookie.map((c) => c.split(';')[0]).join('; ')
                          : cookie.split(';')[0],
                  }
                : undefined;

            const submitted = await app.inject({
                method: 'POST',
                url: `/api/v1/checkins/${session.id}/submit`,
                headers,
                payload: {
                    answers: session.questions.map(
                        (q: {
                            id: string;
                            choices: Array<{ id: string }>;
                        }) => ({
                            questionId: q.id,
                            choiceId: q.choices.at(-1)!.id,
                        }),
                    ),
                    note: 'Export check',
                    expectedRevision: session.revision,
                    idempotencyKey: `export-key-${ageYears}`,
                },
            });
            assert.equal(submitted.statusCode, 200);
            const { previewId } = submitted.json();

            const textExport = await app.inject({
                method: 'POST',
                url: `/api/v1/checkins/${session.id}/previews/${previewId}/export`,
                headers,
                payload: { answers: false, result: true, format: 'text' },
            });
            assert.equal(textExport.statusCode, 200);
            const txt = textExport.body;
            for (const line of expectedLines) {
                assert.ok(txt.includes(line), txt);
            }
            assert.ok(!txt.includes('Rest: Unresolved'), txt);
            assert.ok(!txt.includes('Energy: Unresolved'), txt);
            assert.doesNotMatch(txt, /\(SE \d+, [A-Z]\)/);

            const jsonExport = await app.inject({
                method: 'POST',
                url: `/api/v1/checkins/${session.id}/previews/${previewId}/export`,
                headers,
                payload: { answers: false, result: true, format: 'json' },
            });
            assert.equal(jsonExport.statusCode, 200);
            const exported = jsonExport.json();
            assert.equal(exported.result.methods.rest, 'promis-sum-t@1');
            assert.equal(exported.result.methods.energy, 'promis-sum-t@1');
            assert.equal(exported.result.dimensions[3].normBand, 'Severe');
        }
    } finally {
        await app.close();
        await rm(tmp, { recursive: true, force: true });
        if (previous === undefined) delete process.env.MIRU_RELEASE_ID;
        else process.env.MIRU_RELEASE_ID = previous;
    }
});
