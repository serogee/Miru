import type {
    AnswerRow,
    AssessmentResult,
    Reflection,
} from '../../../shared/contracts';
import { presentAnswer, presentResult } from '../../../shared/presentation';

export type ExportSelection = {
    answers: boolean;
    result: boolean;
    format: 'json' | 'text';
};

type StoredResult = AssessmentResult;

function exportedResult(result: AssessmentResult) {
    const r = presentResult(result);
    return {
        status: r.status,
        code: r.code,
        contextCode: r.contextCode,
        weeklyCode: r.weeklyCode,
        contextDimensions: r.contextDimensions,
        name: r.name,
        description: r.description,
        dimensions: r.dimensions,
        categories: r.categories,
        build: {
            variant: r.body.variant,
            source: r.body.source,
            ageMethod: r.body.ageMethod,
        },
        releaseId: r.releaseId,
        versions: r.versions,
        disclosure: r.disclosure,
    };
}

export function buildExport(
    record: Reflection,
    answers: AnswerRow[],
    note: string,
    selection: ExportSelection,
): Blob {
    if (!selection.answers && !selection.result)
        throw new Error('Choose something to export.');
    const data = {
        demo: true,
        sample: record.sample,
        sampleEdited: record.sampleEdited,
        weekStart: record.weekStart,
        weekEnd: record.weekEnd,
        ...(selection.answers
            ? { answers: answers.map(presentAnswer), note }
            : {}),
        ...(selection.result ? { result: exportedResult(record.result) } : {}),
    };
    const text = exportText(data as unknown as StoredResult & typeof data);
    return new Blob(
        [selection.format === 'json' ? JSON.stringify(data, null, 4) : text],
        {
            type:
                selection.format === 'json'
                    ? 'application/json;charset=utf-8'
                    : 'text/plain;charset=utf-8',
        },
    );
}

function exportText(value: {
    weekStart: string;
    weekEnd: string;
    sample: boolean;
    sampleEdited: boolean;
    answers?: AnswerRow[];
    note?: string;
    result?: ReturnType<typeof exportedResult>;
}): string {
    const lines: string[] = [
        'Miru demo check-in',
        `${value.weekStart} to ${value.weekEnd}`,
        ...(value.sample
            ? [value.sampleEdited ? 'Edited sample week' : 'Sample week']
            : []),
    ];
    if (value.answers)
        lines.push(
            '',
            ...value.answers.flatMap((answer) => [
                answer.question,
                answer.choice,
                '',
            ]),
            'Note',
            value.note || '',
        );
    if (value.result) {
        const r = value.result;
        lines.push(
            '',
            `${r.name}${r.code ? ` (${r.code})` : ''}`,
            r.description,
            ...(r.contextCode
                ? [
                      `Weekly code: ${r.weeklyCode || 'Form unresolved'}; context: ${r.contextCode}`,
                  ]
                : ['Context not recorded']),
            ...r.contextDimensions.map(
                (d) =>
                    `${d.label}: ${d.letter || '?'} | ${d.meaning || 'Unresolved'} (${d.answered}/${d.total})`,
            ),
            ...r.dimensions.map(
                (d) =>
                    `${d.label}: ${d.percentage === null ? 'Unresolved' : `${d.percentage.toFixed(1)} points`} (${d.answered}/${d.total})`,
            ),
            `Build: ${r.build.variant} (${r.build.source})`,
            `Release: ${r.releaseId}`,
            r.disclosure,
        );
    }
    return lines.join('\n') + '\n';
}
