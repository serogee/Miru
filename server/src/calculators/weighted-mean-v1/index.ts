import type {
    ContextDimensionRule,
    FormDimensionRule,
    Release,
    ReleaseQuestion,
} from '../../model.ts';
import type { DimensionCalculator, ScoredDimension } from '../types.ts';

type WeightedMeanRule =
    | Extract<
          FormDimensionRule,
          { method: 'weighted-mean' | 'weighted-mean@1' }
      >
    | ContextDimensionRule;

export const weightedMeanV1: DimensionCalculator<WeightedMeanRule> = {
    id: 'weighted-mean@1',

    validateDimension(
        dimension: WeightedMeanRule,
        questions: ReleaseQuestion[],
    ): void {
        if (!questions.some((q) => q.weight > 0)) {
            throw new Error('A dimension requires a positive question weight.');
        }
        for (const question of questions) {
            for (const choice of question.choices) {
                if (
                    choice.kind !== 'not-sure' &&
                    typeof choice.percentage !== 'number'
                ) {
                    throw new Error(
                        `Weighted-mean question "${question.id}" requires percentage choices.`,
                    );
                }
            }
        }
        const [lower, upper] = dimension.bands;
        if (
            lower.min !== 0 ||
            lower.max !== upper.min ||
            upper.max !== 100 ||
            lower.min >= lower.max ||
            upper.min >= upper.max ||
            lower.maxInclusive ||
            !upper.maxInclusive
        ) {
            throw new Error(
                'Result bands must cover 0 through 100 exactly once.',
            );
        }
        if (lower.letter === upper.letter) {
            throw new Error('Duplicate dimension letters.');
        }
    },

    dimensionLetters(dimension: WeightedMeanRule): string[] {
        return dimension.bands.map((band) => band.letter);
    },

    scoreDimension(
        release: Release,
        selections: Map<string, string>,
        dimension: WeightedMeanRule,
    ): ScoredDimension {
        let numerator = 0;
        let denominator = 0;
        let answered = 0;
        for (const id of dimension.questionIds) {
            const question = release.questions.questions.find(
                (q) => q.id === id,
            )!;
            const choice = question.choices.find(
                (c) => c.id === selections.get(id),
            )!;
            if (
                choice.percentage === undefined ||
                choice.percentage === null ||
                question.weight === 0
            ) {
                continue;
            }
            numerator += choice.percentage * question.weight;
            denominator += question.weight;
            answered++;
        }
        const percentage = denominator ? numerator / denominator : null;
        const minimum =
            'minimumAnswered' in dimension ? dimension.minimumAnswered : 1;
        const band =
            percentage === null || answered < minimum
                ? undefined
                : dimension.bands.find(
                      (b) =>
                          percentage >= b.min &&
                          (b.maxInclusive
                              ? percentage <= b.max
                              : percentage < b.max),
                  );
        return {
            id: dimension.id,
            label: dimension.label,
            percentage,
            letter: band?.letter || null,
            answered,
            total: dimension.questionIds.length,
        };
    },
};
