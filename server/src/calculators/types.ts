import type { ScoreOrientation } from '../../../shared/dimensions.ts';
import type {
    ContextDimensionRule,
    FormDimensionRule,
    Release,
    ReleaseQuestion,
} from '../model.ts';

export type ScoredDimension = {
    id: string;
    label: string;
    percentage: number | null;
    letter: string | null;
    answered: number;
    total: number;
    rawScore?: number | null;
    tScore?: number | null;
    standardError?: number | null;
    normBand?: string | null;
    nearCut?: boolean;
    orientation?: ScoreOrientation;
    hideScore?: boolean;
};

export type AnyDimensionRule = FormDimensionRule | ContextDimensionRule;

export interface DimensionCalculator<
    TRule extends AnyDimensionRule = AnyDimensionRule,
> {
    readonly id: string;
    validateDimension(dimension: TRule, questions: ReleaseQuestion[]): void;
    dimensionLetters(dimension: TRule): string[];
    scoreDimension(
        release: Release,
        selections: Map<string, string>,
        dimension: TRule,
    ): ScoredDimension;
}
