import {
    ResultSchema,
    ProfileSchema,
    type Profile,
    type Answer,
    type AssessmentResult,
    type AnswerRow,
    type MimuForm,
} from '../../shared/contracts.ts';
import {
    displayCopy,
    shapeCodeOf,
    undecidedShapeName,
} from '../../shared/presentation.ts';
import { canonicalMethod, resolveCalculator } from './calculators/index.ts';
import type { Release, Reference } from './model.ts';
import { calendarDay, completedYears, today } from './dates.ts';
import { ServiceError } from './errors.ts';

export function validateProfile(value: Profile, now = new Date()): Profile {
    const profile = ProfileSchema.parse(value);
    const current = calendarDay(today(now));
    for (const [field, date] of [
        ['dateOfBirth', profile.dateOfBirth],
        ['measuredOn', profile.measuredOn],
    ] as const) {
        if (!date) continue;
        try {
            if (calendarDay(date) > current) throw new Error();
        } catch {
            throw new ServiceError('VALIDATION', 'Check the profile dates.', {
                [field]: 'Enter a real date that is not in the future.',
            });
        }
    }
    if (
        profile.dateOfBirth &&
        profile.measuredOn &&
        profile.measuredOn < profile.dateOfBirth
    )
        throw new ServiceError(
            'VALIDATION',
            'The measurement date must be on or after the birth date.',
            { measuredOn: 'Measurements cannot be taken before birth.' },
        );
    if (
        profile.height?.unit === 'ft-in' &&
        profile.height.feet === 0 &&
        profile.height.inches === 0
    )
        throw new ServiceError(
            'VALIDATION',
            'Height must be greater than zero.',
            { height: 'Enter a positive height.' },
        );
    return profile;
}
export function validateAnswers(
    release: Release,
    answers: Answer[],
    complete = false,
): Map<string, string> {
    const selections = new Map<string, string>();
    for (const answer of answers) {
        const question = release.questions.questions.find(
            (q) => q.id === answer.questionId,
        );
        if (
            !question ||
            !question.choices.some((c) => c.id === answer.choiceId) ||
            selections.has(answer.questionId)
        )
            throw new ServiceError(
                'VALIDATION',
                'Choose one valid response for each question.',
            );
        selections.set(answer.questionId, answer.choiceId);
    }
    if (complete && selections.size !== release.questions.questions.length)
        throw new ServiceError(
            'VALIDATION',
            'Respond to every question, including Not sure where needed.',
        );
    return selections;
}
function zAt(bmi: number, row: number[]): number {
    const [, l, m, s] = row;
    return l === 0 ? Math.log(bmi / m) / s : ((bmi / m) ** l - 1) / (l * s);
}
export function referenceZ(
    bmi: number,
    ageMonths: number,
    table: Reference['tables']['female'],
): number | null {
    const low = table.find((row) => row[0] === Math.floor(ageMonths));
    const high = table.find((row) => row[0] === Math.ceil(ageMonths));
    if (!low || !high) return null;
    const fraction = ageMonths - low[0];
    const row = low.map((value, i) => value + fraction * (high[i] - value));
    const raw = zAt(bmi, row);
    const [, l, m, s] = row;
    const atSd = (sd: number) =>
        l === 0 ? m * Math.exp(s * sd) : m * (1 + l * s * sd) ** (1 / l);
    if (raw > 3) return 3 + (bmi - atSd(3)) / (atSd(3) - atSd(2));
    if (raw < -3) return -3 + (bmi - atSd(-3)) / (atSd(-2) - atSd(-3));
    return raw;
}
export function determineBody(
    release: Release,
    profile: Profile,
): AssessmentResult['body'] {
    const rules = release.bodyRules;
    const body: AssessmentResult['body'] = {
        variant: rules.fallback,
        source: 'default',
        reason: 'Profile information is incomplete. This is the default appearance.',
        bmi: null,
        ageAtMeasurementDays: null,
        ageAtMeasurementMonths: null,
        ageAtMeasurementYears: null,
        ageMethod: 'date-of-birth',
        referenceId: rules.referenceId,
    };
    if (
        !profile.dateOfBirth ||
        !profile.measuredOn ||
        !profile.height ||
        !profile.weight ||
        !profile.referenceSex
    )
        return body;
    const ageDays =
        calendarDay(profile.measuredOn) - calendarDay(profile.dateOfBirth);
    const ageYears = completedYears(profile.dateOfBirth, profile.measuredOn);
    if (ageDays < 0)
        throw new ServiceError(
            'VALIDATION',
            'Measurements cannot be taken before birth.',
        );
    body.ageAtMeasurementDays = ageDays;
    body.ageAtMeasurementMonths = ageDays / rules.daysPerMonth;
    body.ageAtMeasurementYears = ageYears;
    if (
        ageYears < rules.supportedAgeYears[0] ||
        ageYears > rules.supportedAgeYears[1]
    ) {
        body.reason =
            'This age is outside the supported reference range. This is the default appearance.';
        return body;
    }
    const cm =
        profile.height.unit === 'cm'
            ? profile.height.value
            : (profile.height.feet * 12 + profile.height.inches) * 2.54;
    const kg =
        profile.weight.value * (profile.weight.unit === 'lb' ? 0.45359237 : 1);
    const bmi = kg / (cm / 100) ** 2;
    if (!Number.isFinite(bmi) || bmi <= 0)
        throw new ServiceError('VALIDATION', 'Check height and weight.');
    const z = referenceZ(
        bmi,
        body.ageAtMeasurementMonths,
        release.reference.tables[profile.referenceSex],
    );
    if (z === null) {
        body.reason =
            'The reference does not cover this measurement age. This is the default appearance.';
        return body;
    }
    body.bmi = bmi;
    body.variant =
        z < rules.lowerZ
            ? rules.below
            : z > rules.upperZ
              ? rules.above
              : rules.within;
    body.source = 'bmi-for-age';
    body.reason = null;
    return body;
}
export function publicForm(
    release: Release,
    code: string,
    variant: AssessmentResult['body']['variant'] = 'medium',
): MimuForm | null {
    const form = release.forms.forms.find((f) => f.code === code.toUpperCase());
    return form
        ? {
              code: form.code,
              name: displayCopy(form.name),
              description: displayCopy(form.description),
              traits: form.traits.map((t) => ({
                  ...t,
                  label: displayCopy(t.label),
                  value: displayCopy(t.value),
              })),
              rig: {
                  code: form.code,
                  build: variant,
                  alt: displayCopy(form.artwork[variant].alt),
              },
          }
        : null;
}
export function calculate(
    release: Release,
    answers: Answer[],
    profile: Profile,
    profileRevision = 0,
): AssessmentResult {
    const selections = validateAnswers(release, answers, true);
    const methods: Record<string, string> = {};
    const dimensions = release.rules.dimensions.map((dimension) => {
        methods[dimension.id] = canonicalMethod(dimension.method);
        return resolveCalculator(dimension.method).scoreDimension(
            release,
            selections,
            dimension,
        );
    });
    const contextHideDefault = release.context?.hideScore ?? false;
    const contextDimensions = (release.context?.dimensions || []).map(
        (dimension) => {
            methods[dimension.id] = canonicalMethod(dimension.method);
            const scored = resolveCalculator(dimension.method).scoreDimension(
                release,
                selections,
                dimension,
            );
            const hideScore = dimension.hideScore ?? contextHideDefault;
            return {
                ...scored,
                ...(hideScore ? { hideScore: true } : {}),
                meaning:
                    dimension.bands.find((b) => b.letter === scored.letter)
                        ?.label || null,
                pair: dimension.bands.map(({ letter, label }) => ({
                    letter,
                    label,
                })),
            };
        },
    );
    const contextCode = contextDimensions.length
        ? contextDimensions.map((d) => d.letter || '?').join('')
        : null;
    const code = dimensions.every((d) => d.letter !== null)
        ? dimensions.map((d) => d.letter).join('')
        : null;
    const shapeCode = shapeCodeOf({ dimensions });
    const body = determineBody(release, profile);
    const form = code ? publicForm(release, code, body.variant) : null;
    return ResultSchema.parse({
        status: code ? 'complete' : 'partial',
        code,
        shapeCode,
        contextDimensions,
        contextCode,
        weeklyCode: code && contextCode ? `${code}-${contextCode}` : null,
        name:
            form?.name ||
            undecidedShapeName(shapeCode) ||
            'Your Mimu for this check-in',
        description:
            form?.description ||
            'Some dimensions have no numeric responses. Your selected answers are retained without assigning a complete form.',
        dimensions,
        categories: release.questions.categories.map((category) => {
            const scored = [...dimensions, ...contextDimensions].find(
                (d) => d.id === category.id,
            );
            if (scored) {
                const {
                    id,
                    label,
                    percentage,
                    letter,
                    answered,
                    total,
                    rawScore,
                    tScore,
                    standardError,
                    normBand,
                    orientation,
                    hideScore,
                } = scored;
                return {
                    id,
                    label,
                    percentage,
                    letter,
                    answered,
                    total,
                    ...(rawScore !== undefined ? { rawScore } : {}),
                    ...(tScore !== undefined ? { tScore } : {}),
                    ...(standardError !== undefined ? { standardError } : {}),
                    ...(normBand !== undefined ? { normBand } : {}),
                    ...(orientation ? { orientation } : {}),
                    ...(hideScore ? { hideScore: true } : {}),
                };
            }
            const questions = release.questions.questions.filter(
                (question) => question.categoryId === category.id,
            );
            let numerator = 0,
                denominator = 0,
                answered = 0;
            for (const question of questions) {
                const choice = question.choices.find(
                    (item) => item.id === selections.get(question.id),
                )!;
                if (
                    choice.percentage === undefined ||
                    choice.percentage === null ||
                    question.weight === 0
                )
                    continue;
                numerator += choice.percentage * question.weight;
                denominator += question.weight;
                answered++;
            }
            return {
                id: category.id,
                label: category.label,
                percentage: denominator ? numerator / denominator : null,
                letter: null,
                answered,
                total: questions.length,
            };
        }),
        body,
        rig: form?.rig || {
            code: null,
            build: body.variant,
            alt: displayCopy(release.forms.unassigned.alt),
        },
        releaseId: release.manifest.releaseId,
        versions: {
            questionnaire: release.questions.version,
            scoring: release.rules.version,
            body: release.bodyRules.version,
            forms: release.forms.version,
            artwork: release.forms.artVersion,
            reference: release.reference.version,
            ...(release.context ? { context: release.context.version } : {}),
            ...(release.references
                ? { references: release.references.version }
                : {}),
        },
        methods,
        profileRevision,
        disclosure: [release.rules.disclosure, release.context?.disclosure]
            .filter(Boolean)
            .join(' '),
    });
}
export function answerRows(release: Release, answers: Answer[]): AnswerRow[] {
    const selections = validateAnswers(release, answers, true);
    return release.questions.questions.map((question) => {
        const choice = question.choices.find(
            (c) => c.id === selections.get(question.id),
        )!;
        return {
            questionId: question.id,
            categoryId: question.categoryId,
            question: question.prompt,
            category: release.questions.categories.find(
                (c) => c.id === question.categoryId,
            )!.label,
            choiceId: choice.id,
            choice: choice.label,
            notSure: choice.kind === 'not-sure',
        };
    });
}
export function displayQuestions(release: Release) {
    const preserveVerbatim = release.questions.schemaVersion >= 3;
    return release.questions.questions.map((question) => {
        const {
            id,
            categoryId,
            stem,
            prompt,
            help,
            allowNotSure,
            referenceId,
            citationText,
            choices,
        } = question;
        const hasNotSure = choices.some((c) => c.kind === 'not-sure');
        return {
            id,
            categoryId,
            ...(stem !== undefined ? { stem } : {}),
            prompt: preserveVerbatim ? prompt : displayCopy(prompt),
            help: help ? (preserveVerbatim ? help : displayCopy(help)) : null,
            allowNotSure: allowNotSure ?? hasNotSure,
            ...(referenceId !== undefined ? { referenceId } : {}),
            ...(citationText !== undefined ? { citationText } : {}),
            choices: choices.map(({ id, label, kind, subInfo }) => ({
                id,
                label: preserveVerbatim ? label : displayCopy(label),
                kind,
                ...(subInfo
                    ? {
                          subInfo: preserveVerbatim
                              ? subInfo
                              : displayCopy(subInfo),
                      }
                    : {}),
            })),
        };
    });
}
