import type {
    AssessmentResult,
    Reflection,
    AnswerRow,
    MimuForm,
    MimuRig,
} from './contracts';

export function displayCopy(value: string) {
    return value.replaceAll('\u00b7', '|').replace(/[\u2013\u2014]/g, '-');
}

/**
 * Returns how to draw a result's Mimu. The form and build always come from
 * the result itself, so weeks saved before the rig existed are drawn too.
 */
export function resultRig(result: AssessmentResult): MimuRig {
    return {
        code: result.code,
        build: result.body.variant,
        alt: displayCopy(result.rig?.alt ?? result.artwork?.alt ?? result.name),
    };
}

/** Returns how to draw a catalog form's Mimu, defaulting to the medium build. */
export function formRig(form: MimuForm): MimuRig {
    return (
        form.rig ?? {
            code: form.code,
            build: 'medium',
            alt: form.artwork?.alt ?? form.name,
        }
    );
}

export function presentResult(result: AssessmentResult): AssessmentResult {
    return {
        ...result,
        name: displayCopy(result.name),
        description: displayCopy(result.description),
        disclosure: displayCopy(result.disclosure),
        ...(result.artwork && {
            artwork: {
                ...result.artwork,
                alt: displayCopy(result.artwork.alt),
            },
        }),
        rig: resultRig(result),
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
