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

/** The character that marks an undecided letter in a shape code. */
export const UNDECIDED_LETTER = '?';

/**
 * Returns a result's shape code: one letter per dimension, with `?` for each
 * dimension the answers left undecided. Results saved before shape codes
 * existed are read from their dimension letters.
 */
export function shapeCodeOf(
    result: Pick<AssessmentResult, 'shapeCode' | 'dimensions'>,
): string {
    return (
        result.shapeCode ??
        result.dimensions.map((d) => d.letter ?? UNDECIDED_LETTER).join('')
    );
}

/** Counts the undecided letters in a shape code. */
export function undecidedCount(shapeCode: string): number {
    return [...shapeCode].filter((c) => c === UNDECIDED_LETTER).length;
}

/**
 * Returns a gentle name for a shape with undecided letters, or null when
 * every letter is decided.
 */
export function undecidedShapeName(shapeCode: string): string | null {
    const open = undecidedCount(shapeCode);
    if (open === 0) return null;
    if (open === shapeCode.length) return 'Still taking shape';
    if (open === 1) return 'Almost formed';
    if (open * 2 <= shapeCode.length) return 'Half formed';
    return 'Melting into shape';
}

/**
 * Returns how to draw a result's Mimu. The form and build always come from
 * the result itself, so weeks saved before the rig existed are drawn too.
 */
export function resultRig(result: AssessmentResult): MimuRig {
    const shape = result.code ? null : openShapeCode(result);
    return {
        code: result.code ?? shape,
        build: result.body.variant,
        alt: shape
            ? undecidedAlt(shape)
            : displayCopy(
                  result.rig?.alt ?? result.artwork?.alt ?? result.name,
              ),
    };
}

/** Returns the shape code when it has undecided letters, otherwise null. */
function openShapeCode(result: AssessmentResult): string | null {
    if (!result.shapeCode && !result.dimensions?.length) return null;
    const shape = shapeCodeOf(result);
    return undecidedCount(shape) > 0 ? shape : null;
}

/** Describes an undecided Mimu for screen readers, without any scores. */
export function undecidedAlt(shapeCode: string): string {
    const open = undecidedCount(shapeCode);
    const name = undecidedShapeName(shapeCode) ?? 'Still taking shape';
    return `${name} Mimu tilts its head, with ${open} of ${shapeCode.length} letters still open.`;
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

/** Presents a result. Legacy sprite references are left out of responses. */
export function presentResult(result: AssessmentResult): AssessmentResult {
    const { artwork: _legacy, ...current } = result;
    return {
        ...current,
        shapeCode: shapeCodeOf(result),
        name: displayCopy(result.name),
        description: displayCopy(result.description),
        disclosure: displayCopy(result.disclosure),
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
