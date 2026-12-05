import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { emptyProfile, ResultSchema } from '../../shared/contracts.ts';
import {
    displayCopy,
    presentResult,
    shapeCodeOf,
    undecidedCount,
    undecidedShapeName,
} from '../../shared/presentation.ts';
import {
    calculate,
    validateProfile,
    referenceZ,
    determineBody,
    displayQuestions,
    validateAnswers,
    publicForm,
} from '../src/assessment.ts';
import { calendarDay, today, weekRange } from '../src/dates.ts';
import {
    validateRelease,
    loadRelease,
    publishRelease,
    readRelease,
} from '../src/config.ts';
import {
    draftRelease,
    fixture,
    answersFor,
    serverRoot,
} from './test-fixture.ts';

test('all 128 weekly codes keep context independent from 16 forms and artwork', async () => {
    const config = await loadRelease(serverRoot, 'miru-weekly-demo-5');
    const codes = new Set<string>();
    const suffixes = new Set<string>();
    for (const form of config.forms.forms) {
        const original = calculate(
            config,
            answersFor(config, form.code),
            emptyProfile,
        );
        for (let pattern = 0; pattern < 8; pattern++) {
            const answers = answersFor(config, form.code).map((answer) => {
                const index = config.context!.dimensions.findIndex((d) =>
                    d.questionIds.includes(answer.questionId),
                );
                if (index < 0) return answer;
                const question = config.questions.questions.find(
                    (q) => q.id === answer.questionId,
                )!;
                const ordered = question.choices
                    .filter((c) => c.percentage !== null)
                    .sort((a, b) => a.percentage! - b.percentage!);
                return {
                    ...answer,
                    choiceId: (pattern & (1 << index)
                        ? ordered.at(-1)!
                        : ordered[0]
                    ).id,
                };
            });
            const result = calculate(config, answers, emptyProfile);
            assert.equal(result.code, form.code);
            assert.deepEqual(result.rig, original.rig);
            assert.deepEqual(result.body, original.body);
            assert.equal(result.contextDimensions.length, 3);
            assert.match(result.contextCode!, /^[MH][FI][AB]$/);
            assert.ok(
                result.contextDimensions.every(
                    (d) => d.meaning && d.answered === 4,
                ),
            );
            codes.add(result.weeklyCode!);
            suffixes.add(result.contextCode!);
        }
    }
    assert.equal(codes.size, 128);
    assert.equal(suffixes.size, 8);
    assert.equal(config.forms.forms.length, 16);
});

test('distinct context letters preserve scores, boundaries and prior release bytes', async () => {
    const old = await loadRelease(serverRoot, 'miru-weekly-demo-4');
    const current = await loadRelease(serverRoot, 'miru-weekly-demo-5');
    assert.equal(current.context!.version, '2.0.0-demo.1');
    assert.deepEqual(current.manifest.assets, old.manifest.assets);
    for (const [key, entry] of Object.entries(old.manifest.documents)) {
        if (key !== 'context')
            assert.equal(current.manifest.documents[key].sha256, entry.sha256);
    }
    const answers = answersFor(current);
    const before = calculate(old, answers, emptyProfile);
    const after = calculate(current, answers, emptyProfile);
    assert.equal(before.contextCode, 'MRA');
    assert.equal(after.contextCode, 'MFA');
    assert.deepEqual(after.dimensions, before.dimensions);
    assert.deepEqual(after.body, before.body);
    assert.deepEqual(after.rig, before.rig);
    assert.deepEqual(
        after.contextDimensions.map((d) => d.percentage),
        before.contextDimensions.map((d) => d.percentage),
    );
    const formLetters = new Set(
        old.rules.dimensions.flatMap((d) =>
            d.method === 'promis-sum-t@1'
                ? [...d.letters]
                : d.bands.map((b) => b.letter),
        ),
    );
    assert.ok(
        current.context!.dimensions.every((d) =>
            d.bands.every((b) => !formLetters.has(b.letter)),
        ),
    );
    for (const [value, expected] of [
        [49.999, 'HIB'],
        [50, 'MFA'],
        [100, 'MFA'],
    ] as const) {
        const config = structuredClone(current);
        for (const dimension of config.context!.dimensions)
            for (const question of config.questions.questions.filter((q) =>
                dimension.questionIds.includes(q.id),
            ))
                question.choices[2].percentage = value;
        assert.equal(
            calculate(config, answers, emptyProfile).contextCode,
            expected,
        );
    }
    const unsure = answers.map((a) =>
        current.context!.dimensions.some((d) =>
            d.questionIds.includes(a.questionId),
        )
            ? { ...a, choiceId: 'not-sure' }
            : a,
    );
    const unknown = calculate(current, unsure, emptyProfile);
    assert.equal(unknown.contextCode, '???');
    assert.ok(
        unknown.contextDimensions.every(
            (d) =>
                d.letter === null &&
                d.meaning === null &&
                d.percentage === null,
        ),
    );
});

test('context bands use raw boundaries, inverse items, configurable coverage and unknown markers', async () => {
    const config = await readRelease(
        join(serverRoot, 'config/drafts/miru-weekly-demo-2'),
        false,
    );
    for (const id of ['movement-03', 'food-drinks-03']) {
        const q = config.questions.questions.find((q) => q.id === id)!;
        assert.deepEqual(
            q.choices.map((c) => c.percentage),
            [100, 75, 50, 25, 0, null],
        );
    }
    const answers = answersFor(config).map((a) =>
        config.context!.dimensions.some((d) =>
            d.questionIds.includes(a.questionId),
        )
            ? { ...a, choiceId: 'not-sure' }
            : a,
    );
    assert.equal(calculate(config, answers, emptyProfile).contextCode, '???');
    answers.find((a) => a.questionId === 'movement-01')!.choiceId = 'sometimes';
    assert.equal(
        calculate(config, answers, emptyProfile).weeklyCode,
        'RPCE-M??',
    );
    config.questions.questions.find(
        (q) => q.id === 'movement-01',
    )!.choices[2].percentage = 49.999;
    assert.equal(calculate(config, answers, emptyProfile).contextCode, 'T??');
    config.context!.dimensions[0].minimumAnswered = 2;
    assert.equal(calculate(config, answers, emptyProfile).contextCode, '???');
    const legacyConfig = await draftRelease();
    const legacy = calculate(
        legacyConfig,
        answersFor(legacyConfig),
        emptyProfile,
    );
    assert.equal(legacy.contextCode, null);
    assert.deepEqual(legacy.contextDimensions, []);
    config.context!.dimensions[0].questionIds[0] = 'rest-01';
    assert.throws(() => validateRelease(config), /independent/);
});

test('all 16 independent binary combinations select their catalog forms', async () => {
    const config = await draftRelease();
    for (const form of config.forms.forms) {
        const result = calculate(
            config,
            answersFor(config, form.code),
            emptyProfile,
        );
        assert.equal(result.code, form.code);
        assert.equal(result.name, form.name);
        assert.equal(result.body.source, 'default');
        assert.equal(result.artwork, undefined);
        assert.deepEqual(result.rig, {
            code: form.code,
            build: 'medium',
            alt: displayCopy(form.artwork.medium.alt),
        });
    }
});
test('results and forms describe their Mimu rig, including saved weeks without one', async () => {
    const config = await loadRelease(serverRoot);
    const result = calculate(config, answersFor(config, 'SLTD'), emptyProfile);
    assert.deepEqual(result.rig, {
        code: 'SLTD',
        build: 'medium',
        alt: publicForm(config, 'SLTD')!.rig!.alt,
    });
    const rpce = config.forms.forms.find((form) => form.code === 'RPCE')!;
    for (const variant of ['slender', 'medium', 'fuller'] as const) {
        const form = publicForm(config, 'RPCE', variant)!;
        assert.equal(form.artwork, undefined);
        assert.deepEqual(form.rig, {
            code: 'RPCE',
            build: variant,
            alt: displayCopy(rpce.artwork[variant].alt),
        });
    }
    const demo7 = await loadRelease(serverRoot, 'miru-weekly-demo-7');
    const unresolved = calculate(
        demo7,
        answersFor(demo7).map((a) =>
            a.questionId.startsWith('rest-')
                ? { ...a, choiceId: 'not-sure' }
                : a,
        ),
        emptyProfile,
    );
    assert.equal(unresolved.rig!.code, null);
    assert.equal(unresolved.rig!.alt, demo7.forms.unassigned.alt);
    const { rig: _rig, ...current } = result;
    const legacy = {
        ...current,
        code: 'RPCD',
        body: { ...result.body, variant: 'fuller' as const },
        artwork: {
            url: '/media/v2/rpcd-fuller.png',
            width: 1024,
            height: 1536,
            alt: 'Cozy Mimu sits — fuller build.',
        },
    };
    const presented = presentResult(legacy);
    assert.equal(presented.artwork, undefined);
    assert.deepEqual(presented.rig, {
        code: 'RPCD',
        build: 'fuller',
        alt: 'Cozy Mimu sits - fuller build.',
    });
});

test('nonlinear percentages and unequal weights calculate a weighted mean', async () => {
    const config = await draftRelease();
    const group = config.questions.questions.filter(
        (q) => q.categoryId === 'rest',
    );
    group[0].weight = 2;
    group[1].weight = 1;
    group[2].weight = 0;
    group[3].weight = 0;
    group[0].choices[2].percentage = 60;
    group[1].choices[2].percentage = 40;
    const answers = answersFor(config).map((a) =>
        a.questionId.startsWith('rest-') ? { ...a, choiceId: 'sometimes' } : a,
    );
    assert.ok(
        Math.abs(
            calculate(config, answers, emptyProfile).dimensions[0].percentage! -
                160 / 3,
        ) < 1e-12,
    );
});
test('Not sure is excluded, all-uncertain dimensions remain unresolved, and boundaries use raw values', async () => {
    const config = await draftRelease();
    let answers = answersFor(config).map((a) =>
        a.questionId.startsWith('rest-') ? { ...a, choiceId: 'not-sure' } : a,
    );
    let result = calculate(config, answers, emptyProfile);
    assert.equal(result.code, null);
    assert.equal(result.dimensions[0].percentage, null);
    answers[0].choiceId = 'sometimes';
    result = calculate(config, answers, emptyProfile);
    assert.equal(result.dimensions[0].percentage, 50);
    assert.equal(result.dimensions[0].letter, 'R');
    assert.equal(result.dimensions[0].answered, 1);
    config.questions.questions[0].choices[2].percentage = 49.9999;
    assert.equal(
        calculate(config, answers, emptyProfile).dimensions[0].letter,
        'S',
    );
    config.questions.questions[0].choices[2].percentage = 50.0001;
    assert.equal(
        calculate(config, answers, emptyProfile).dimensions[0].letter,
        'R',
    );
});
test('duplicate selections, invalid choices, and incomplete submissions fail validation', async () => {
    const config = await draftRelease(),
        answers = answersFor(config);
    assert.throws(() =>
        validateAnswers(config, [...answers, answers[0]], true),
    );
    assert.throws(() =>
        validateAnswers(config, [
            { questionId: 'rest-01', choiceId: 'injected' },
        ]),
    );
    assert.throws(() => calculate(config, answers.slice(1), emptyProfile));
    const publicData = JSON.stringify(displayQuestions(config));
    assert.ok(!publicData.includes('percentage'));
    assert.ok(!publicData.includes('weight'));
});
test('configuration rejects broken references, duplicate IDs, zero weights, range gaps, and missing forms', async () => {
    const original = await draftRelease();
    for (const mutate of [
        (c: typeof original) => {
            c.questions.questions[1].id = c.questions.questions[0].id;
        },
        (c: typeof original) => {
            c.rules.dimensions[0].questionIds[0] = 'missing';
        },
        (c: typeof original) => {
            c.questions.questions
                .filter((q) => q.categoryId === 'rest')
                .forEach((q) => {
                    q.weight = 0;
                });
        },
        (c: typeof original) => {
            const first = c.rules.dimensions[0]!;
            if (first.method !== 'promis-sum-t@1') first.bands[1]!.min = 51;
        },
        (c: typeof original) => {
            c.forms.forms.pop();
        },
    ]) {
        const config = structuredClone(original);
        mutate(config);
        assert.throws(() => validateRelease(config));
    }
});
test('WHO independently published examples match BMI z-scores after LMS interpolation', async () => {
    const { reference } = await draftRelease();
    // Golden examples: WHO anthroplus tests/testthat/test-zscores.R, commit 7cfcdb3.
    assert.ok(
        Math.abs(
            referenceZ(18.7 / 1.138 ** 2, 60.32, reference.tables.female)! -
                -0.58,
        ) < 0.005,
    );
    assert.ok(
        Math.abs(
            referenceZ(20.5 / 1.136 ** 2, 60.911701, reference.tables.female)! -
                0.42,
        ) < 0.005,
    );
});
test('DOB and measurement dates determine age without a midpoint or timezone dependence', async () => {
    const config = await draftRelease();
    const profile = {
        ...emptyProfile,
        dateOfBirth: '2010-11-15',
        measuredOn: '2026-11-14',
        referenceSex: 'female' as const,
        height: { unit: 'cm' as const, value: 160 },
        weight: { unit: 'kg' as const, value: 50 },
    };
    const result = determineBody(config, profile);
    assert.equal(result.ageAtMeasurementYears, 15);
    assert.equal(
        result.ageAtMeasurementDays,
        calendarDay('2026-11-14') - calendarDay('2010-11-15'),
    );
    assert.equal(
        result.ageAtMeasurementMonths,
        result.ageAtMeasurementDays! / 30.4375,
    );
    assert.equal(
        determineBody(config, { ...profile, measuredOn: '2026-11-15' })
            .ageAtMeasurementYears,
        16,
    );
    assert.equal(
        today(new Date('2026-11-14T17:00:00Z'), 'Asia/Manila'),
        '2026-11-15',
    );
    assert.equal(today(new Date('2026-11-14T17:00:00Z')), '2026-11-14');
    assert.equal(calendarDay('2024-03-01') - calendarDay('2024-02-28'), 2);
    assert.throws(() => calendarDay('2025-02-29'));
    assert.throws(() =>
        validateProfile(
            { ...profile, dateOfBirth: '2030-01-01' },
            new Date('2026-11-15'),
        ),
    );
    assert.throws(() =>
        validateProfile(
            { ...profile, measuredOn: '2009-01-01' },
            new Date('2026-11-15'),
        ),
    );
    assert.equal(
        determineBody(config, { ...profile, dateOfBirth: '1990-01-01' }).source,
        'default',
    );
});
test('unit conversions produce equivalent BMI and do not change the weekly code', async () => {
    const config = await draftRelease(),
        answers = answersFor(config);
    const metric = {
        ...emptyProfile,
        dateOfBirth: '2010-06-01',
        measuredOn: '2026-06-01',
        referenceSex: 'male' as const,
        height: { unit: 'cm' as const, value: 165.1 },
        weight: { unit: 'kg' as const, value: 54.4310844 },
    };
    const imperial = {
        ...metric,
        height: { unit: 'ft-in' as const, feet: 5, inches: 5 },
        weight: { unit: 'lb' as const, value: 120 },
    };
    const a = calculate(config, answers, metric),
        b = calculate(config, answers, imperial);
    assert.ok(Math.abs(a.body.bmi! - b.body.bmi!) < 1e-10);
    assert.equal(a.body.variant, b.body.variant);
    assert.equal(a.code, b.code);
    assert.deepEqual(weekRange('2026-01-01', 1), {
        weekStart: '2025-12-29',
        weekEnd: '2026-01-04',
    });
});
test('body bands include both boundaries and JSON edits change only the appearance', async () => {
    const config = await draftRelease();
    for (const sex of ['female', 'male'] as const)
        config.reference.tables[sex] = config.reference.tables[sex].map(
            ([month]) => [month, 1, 20, 0.25],
        );
    const profile = {
        ...emptyProfile,
        dateOfBirth: '2010-01-01',
        measuredOn: '2026-01-01',
        referenceSex: 'female' as const,
        height: { unit: 'cm' as const, value: 100 },
        weight: { unit: 'kg' as const, value: 10 },
    };
    const answers = answersFor(config);
    const expectedCode = calculate(config, answers, profile).code;
    for (const [weight, variant] of [
        [9, 'slender'],
        [10, 'medium'],
        [25, 'medium'],
        [26, 'fuller'],
    ] as const) {
        const result = calculate(config, answers, {
            ...profile,
            weight: { unit: 'kg', value: weight },
        });
        assert.equal(result.body.variant, variant);
        assert.equal(result.code, expectedCode);
    }
    config.bodyRules.upperZ = 0;
    assert.equal(
        calculate(config, answers, {
            ...profile,
            weight: { unit: 'kg', value: 21 },
        }).body.variant,
        'fuller',
    );
});
test('publication is immutable and catches changed documents', async (t) => {
    const f = await fixture();
    t.after(f.cleanup);
    await assert.rejects(
        () => publishRelease(f.root, f.draft),
        /cannot be overwritten/,
    );
    const file = join(f.root, 'config/releases/miru-weekly-demo-1/rules.json');
    const before = await readFile(file);
    await writeFile(file, before.toString() + ' ');
    await assert.rejects(
        () => loadRelease(f.root),
        /Published document changed/,
    );
    await writeFile(file, before);
    await loadRelease(f.root);
});

test('question help release preserves calculations and legacy content', async () => {
    const old = await loadRelease(serverRoot, 'miru-weekly-demo-3');
    const current = await loadRelease(serverRoot, 'miru-weekly-demo-4');
    assert.equal(current.questions.questions.length, 28);
    assert.ok(
        displayQuestions(current).every((q) => q.help && q.help.length > 20),
    );
    assert.ok(displayQuestions(old).every((q) => q.help === null));
    for (const form of old.forms.forms) {
        const answers = answersFor(old, form.code);
        const before = calculate(old, answers, emptyProfile);
        const after = calculate(current, answers, emptyProfile);
        assert.deepEqual(after.dimensions, before.dimensions);
        assert.deepEqual(after.contextDimensions, before.contextDimensions);
        assert.deepEqual(after.body, before.body);
        assert.deepEqual(after.rig, before.rig);
    }
    assert.deepEqual(current.manifest.assets, old.manifest.assets);
    for (const [key, entry] of Object.entries(old.manifest.documents)) {
        if (key !== 'questions')
            assert.equal(current.manifest.documents[key].sha256, entry.sha256);
    }
});

test('choice sub info is versioned with the day ranges', async () => {
    const previous = await loadRelease(serverRoot, 'miru-weekly-demo-5');
    const current = await loadRelease(serverRoot, 'miru-weekly-demo-6');
    const expected = {
        never: '0 days',
        rarely: '1-2 days',
        sometimes: '3-4 days',
        often: '5-6 days',
        always: '7 days',
    };
    const questionIds = [
        'rest-01',
        'feelings-01',
        'pressure-01',
        'energy-01',
        'access-04',
    ];
    const questions = new Map(
        displayQuestions(current).map((question) => [question.id, question]),
    );

    for (const questionId of questionIds) {
        assert.deepEqual(
            Object.fromEntries(
                questions
                    .get(questionId)!
                    .choices.filter((choice) => choice.kind === 'frequency')
                    .map((choice) => [choice.id, choice.subInfo]),
            ),
            expected,
        );
    }
    assert.ok(
        displayQuestions(previous).every((question) =>
            question.choices.every((choice) => choice.subInfo === undefined),
        ),
    );

    for (const form of current.forms.forms) {
        const answers = answersFor(current, form.code);
        const before = calculate(previous, answers, emptyProfile);
        const after = calculate(current, answers, emptyProfile);
        assert.deepEqual(after.dimensions, before.dimensions);
        assert.deepEqual(after.contextDimensions, before.contextDimensions);
        assert.deepEqual(after.body, before.body);
        assert.deepEqual(after.rig, before.rig);
    }
    assert.deepEqual(current.manifest.assets, previous.manifest.assets);
    for (const [key, entry] of Object.entries(previous.manifest.documents)) {
        if (key !== 'questions')
            assert.equal(current.manifest.documents[key].sha256, entry.sha256);
    }
});

test('every published release still loads and draws its forms with the rig', async () => {
    const previous = await loadRelease(serverRoot, 'miru-weekly-demo-6');
    const demo7 = await loadRelease(serverRoot, 'miru-weekly-demo-7');
    const current = await loadRelease(serverRoot);
    assert.equal(current.manifest.releaseId, 'miru-weekly-v1-pediatric');
    const allIds = [
        ...Array.from({ length: 8 }, (_, i) => `miru-weekly-demo-${i + 1}`),
        'miru-weekly-v1-pediatric',
        'miru-weekly-v1-adult',
    ];
    for (const id of allIds) {
        const release = await loadRelease(serverRoot, id);
        for (const form of release.forms.forms)
            for (const variant of ['slender', 'medium', 'fuller'] as const) {
                const shown = publicForm(release, form.code, variant)!;
                assert.equal(shown.artwork, undefined);
                assert.deepEqual(shown.rig, {
                    code: form.code,
                    build: variant,
                    alt: displayCopy(form.artwork[variant].alt),
                });
            }
    }
    for (const form of demo7.forms.forms) {
        const answers = answersFor(previous, form.code);
        const before = calculate(previous, answers, emptyProfile);
        const after = calculate(demo7, answers, emptyProfile);
        assert.deepEqual(after.dimensions, before.dimensions);
        assert.deepEqual(after.contextDimensions, before.contextDimensions);
        assert.deepEqual(after.body, before.body);
        assert.equal(after.weeklyCode, before.weeklyCode);
        assert.equal(after.rig!.code, before.rig!.code);
        assert.equal(after.rig!.build, before.rig!.build);
    }
    for (const [key, entry] of Object.entries(previous.manifest.documents)) {
        if (key !== 'forms')
            assert.equal(demo7.manifest.documents[key].sha256, entry.sha256);
    }
});

test('Not sure answers keep each undecided letter as ? in the shape code', async () => {
    const config = await draftRelease();
    const names = [
        null,
        'Almost formed',
        'Half formed',
        'Melting into shape',
        'Still taking shape',
    ];
    for (let open = 0; open <= 4; open++) {
        const undecided = config.rules.dimensions
            .slice(0, open)
            .flatMap((d) => d.questionIds);
        const answers = answersFor(config, 'RPCE').map((a) =>
            undecided.includes(a.questionId)
                ? { ...a, choiceId: 'not-sure' }
                : a,
        );
        const result = calculate(config, answers, emptyProfile);
        const expected = '????'.slice(0, open) + 'RPCE'.slice(open);
        assert.equal(result.shapeCode, expected);
        assert.equal(undecidedCount(result.shapeCode!), open);
        assert.equal(result.code, open ? null : 'RPCE');
        assert.equal(result.status, open ? 'partial' : 'complete');
        if (open) assert.equal(result.name, names[open]);
    }
    const middle = answersFor(config, 'SLTD').map((a) =>
        config.rules.dimensions[2]!.questionIds.includes(a.questionId)
            ? { ...a, choiceId: 'not-sure' }
            : a,
    );
    assert.equal(calculate(config, middle, emptyProfile).shapeCode, 'SL?D');
});

test('complete v1 results always give a full shape code equal to the code', async () => {
    for (const id of ['miru-weekly-v1-adult', 'miru-weekly-v1-pediatric']) {
        const config = await loadRelease(serverRoot, id);
        for (const code of ['RPCE', 'SLTD', 'RLCD']) {
            const result = calculate(
                config,
                answersFor(config, code),
                emptyProfile,
            );
            assert.equal(result.code, code);
            assert.equal(result.shapeCode, code);
        }
    }
});

test('results saved before shape codes read theirs from dimension letters', async () => {
    const config = await draftRelease();
    const answers = answersFor(config, 'RPCE').map((a) =>
        config.rules.dimensions[3]!.questionIds.includes(a.questionId)
            ? { ...a, choiceId: 'not-sure' }
            : a,
    );
    const { shapeCode: _dropped, ...legacy } = calculate(
        config,
        answers,
        emptyProfile,
    );
    const parsed = ResultSchema.parse(legacy);
    assert.equal(parsed.shapeCode, undefined);
    assert.equal(shapeCodeOf(parsed), 'RPC?');
    assert.equal(presentResult(parsed).shapeCode, 'RPC?');
    const roundTrip = ResultSchema.parse(
        JSON.parse(JSON.stringify(presentResult(parsed))),
    );
    assert.equal(roundTrip.shapeCode, 'RPC?');
    assert.throws(() => ResultSchema.parse({ ...parsed, shapeCode: 'R-C?' }));
});

test('undecided shape names follow how many letters are open', () => {
    assert.equal(undecidedShapeName('RPCE'), null);
    assert.equal(undecidedShapeName('RPC?'), 'Almost formed');
    assert.equal(undecidedShapeName('R?C?'), 'Half formed');
    assert.equal(undecidedShapeName('?P??'), 'Melting into shape');
    assert.equal(undecidedShapeName('????'), 'Still taking shape');
});
