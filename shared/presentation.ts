import type { AssessmentResult, Reflection, AnswerRow } from './contracts';

export function displayCopy(value: string) {
    return value.replaceAll('\u00b7', '|').replace(/[\u2013\u2014]/g, '-');
}

export function presentResult(result: AssessmentResult): AssessmentResult {
    return {
        ...result,
        name: displayCopy(result.name),
        description: displayCopy(result.description),
        disclosure: displayCopy(result.disclosure),
        artwork: { ...result.artwork, alt: displayCopy(result.artwork.alt) },
        body: {
            ...result.body,
            reason: result.body.reason ? displayCopy(result.body.reason) : null,
        },
        dimensions: result.dimensions.map((d) => ({
            ...d,
            label: displayCopy(d.label),
        })),
        categories: result.categories.map((d) => ({
            ...d,
            label: displayCopy(d.label),
        })),
        contextDimensions: result.contextDimensions.map((d) => ({
            ...d,
            label: displayCopy(d.label),
            meaning: d.meaning ? displayCopy(d.meaning) : null,
            pair: d.pair.map((p) => ({ ...p, label: displayCopy(p.label) })),
        })),
    };
}

export function presentReflection(record: Reflection): Reflection {
    return { ...record, result: presentResult(record.result) };
}

export function presentAnswer(answer: AnswerRow): AnswerRow {
    return {
        ...answer,
        category: displayCopy(answer.category),
        question: displayCopy(answer.question),
        choice: displayCopy(answer.choice),
    };
}
