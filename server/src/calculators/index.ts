import type { AnyDimensionRule, DimensionCalculator } from './types.ts';
import { promisSumTV1 } from './promis-sum-t-v1/index.ts';
import { weightedMeanV1 } from './weighted-mean-v1/index.ts';

const REGISTRY: Record<string, DimensionCalculator<any>> = {
    'weighted-mean': weightedMeanV1,
    'weighted-mean@1': weightedMeanV1,
    'promis-sum-t@1': promisSumTV1,
};

export function canonicalMethod(method: string): string {
    return resolveCalculator(method).id;
}

export function resolveCalculator<TRule extends AnyDimensionRule>(
    method: TRule['method'] | string,
): DimensionCalculator<TRule> {
    const calculator = REGISTRY[method];
    if (!calculator) {
        throw new Error(`Unknown scoring method: ${method}`);
    }
    return calculator as DimensionCalculator<TRule>;
}

export type {
    DimensionCalculator,
    ScoredDimension,
    AnyDimensionRule,
} from './types.ts';
