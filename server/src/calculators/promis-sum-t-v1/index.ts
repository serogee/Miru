import type {
    PromisSumTDimensionRule,
    Release,
    ReleaseQuestion,
} from '../../model.ts';
import { tScoreOrientation } from '../../../../shared/dimensions.ts';
import type { DimensionCalculator, ScoredDimension } from '../types.ts';

function attainableRawSums(questions: ReleaseQuestion[]): Set<number> {
    let sums = new Set<number>([0]);
    for (const question of questions) {
        const scores = question.choices
            .filter((c) => c.kind !== 'not-sure')
            .map((c) => c.score);
        if (scores.some((s) => typeof s !== 'number' || !Number.isInteger(s))) {
            throw new Error(
                `PROMIS question "${question.id}" requires integer choice scores.`,
            );
        }
        const next = new Set<number>();
        for (const sum of sums) {
            for (const score of scores as number[]) {
                next.add(sum + score);
            }
        }
        sums = next;
    }
    return sums;
}

function validateNormBands(bands: PromisSumTDimensionRule['normBands']): void {
    if (bands.length === 0) return;
    if (bands[0]!.min !== null) {
        throw new Error('Normative bands must start with an unbounded min.');
    }
    if (bands.at(-1)!.max !== null) {
        throw new Error('Normative bands must end with an unbounded max.');
    }
    for (let i = 0; i < bands.length; i++) {
        const band = bands[i]!;
        if (band.min !== null && band.max !== null && band.min >= band.max) {
            throw new Error('Normative band min must be less than max.');
        }
        if (i < bands.length - 1) {
            const next = bands[i + 1]!;
            if (
                band.max === null ||
                next.min === null ||
                band.max !== next.min
            ) {
                throw new Error(
                    'Normative bands must be contiguous without gaps.',
                );
            }
            if (band.maxInclusive) {
                throw new Error(
                    'Intermediate normative bands must use exclusive upper bounds.',
                );
            }
        }
    }
}

export const promisSumTV1: DimensionCalculator<PromisSumTDimensionRule> = {
    id: 'promis-sum-t@1',

    validateDimension(
        dimension: PromisSumTDimensionRule,
        questions: ReleaseQuestion[],
    ): void {
        if (dimension.letters[0] === dimension.letters[1]) {
            throw new Error('Duplicate dimension letters.');
        }
        tScoreOrientation(dimension.id, dimension.letters);
        for (const question of questions) {
            if (question.weight !== 1) {
                throw new Error(
                    `PROMIS dimension "${dimension.id}" does not support custom weights (question "${question.id}").`,
                );
            }
            const hasNotSure =
                question.allowNotSure === true ||
                question.choices.some((c) => c.kind === 'not-sure');
            if (hasNotSure) {
                throw new Error(
                    `PROMIS dimension "${dimension.id}" requires allowNotSure: false (question "${question.id}").`,
                );
            }
        }
        const expectedSums = attainableRawSums(questions);
        const tableKeys = Object.keys(dimension.rawToT).map((k) => Number(k));
        if (tableKeys.length !== expectedSums.size) {
            throw new Error(
                `PROMIS rawToT table for "${dimension.id}" has ${tableKeys.length} entries, expected ${expectedSums.size}.`,
            );
        }
        for (const sum of expectedSums) {
            if (!(String(sum) in dimension.rawToT)) {
                throw new Error(
                    `PROMIS rawToT table for "${dimension.id}" is missing raw sum ${sum}.`,
                );
            }
        }
        validateNormBands(dimension.normBands);
    },

    dimensionLetters(dimension: PromisSumTDimensionRule): string[] {
        return [...dimension.letters];
    },

    scoreDimension(
        release: Release,
        selections: Map<string, string>,
        dimension: PromisSumTDimensionRule,
    ): ScoredDimension {
        let rawSum = 0;
        let answered = 0;
        for (const id of dimension.questionIds) {
            const question = release.questions.questions.find(
                (q) => q.id === id,
            )!;
            const choiceId = selections.get(id);
            const choice = question.choices.find((c) => c.id === choiceId);
            if (
                !choice ||
                choice.kind === 'not-sure' ||
                typeof choice.score !== 'number'
            ) {
                continue;
            }
            rawSum += choice.score;
            answered++;
        }
        const total = dimension.questionIds.length;
        const orientation = tScoreOrientation(dimension.id, dimension.letters);
        if (answered !== total) {
            return {
                id: dimension.id,
                label: dimension.label,
                percentage: null,
                letter: null,
                answered,
                total,
                rawScore: null,
                tScore: null,
                standardError: null,
                normBand: null,
                ...(orientation ? { orientation } : {}),
            };
        }
        const entry = dimension.rawToT[String(rawSum)];
        if (!entry) {
            throw new Error(
                `No PROMIS T-score mapping for dimension "${dimension.id}" raw sum ${rawSum}.`,
            );
        }
        const [tScore, standardError] = entry;
        const roundedT = Math.round(tScore);
        const letter =
            roundedT < dimension.letterCut
                ? dimension.letters[0]
                : dimension.letters[1];
        const normBand =
            dimension.normBands.find((band) => {
                const aboveMin = band.min === null || roundedT >= band.min;
                const belowMax =
                    band.max === null ||
                    (band.maxInclusive
                        ? roundedT <= band.max
                        : roundedT < band.max);
                return aboveMin && belowMax;
            })?.label ?? null;
        const nearCut = Math.abs(tScore - dimension.letterCut) <= standardError;
        return {
            id: dimension.id,
            label: dimension.label,
            percentage: null,
            letter,
            answered,
            total,
            rawScore: rawSum,
            tScore,
            standardError,
            normBand,
            nearCut,
            ...(orientation ? { orientation } : {}),
        };
    },
};
