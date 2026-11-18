import { describe, expect, it } from 'vitest';
import type { Reflection } from '../../../../shared/contracts';
import {
    trendSegments,
    trendValue,
    trendWeeks,
} from '../../../src/pages/WeeklyTrends';

function week(date: string, sample = false): Reflection {
    return {
        id: date,
        weekStart: date,
        weekEnd: date,
        createdAt: date,
        updatedAt: date,
        revision: 1,
        sample,
        sampleEdited: false,
        result: {
            status: 'complete',
            code: 'RPTE',
            contextCode: 'TRA',
            weeklyCode: 'RPTE-TRA',
            name: 'Test Mimu',
            description: 'Test description',
            disclosure: 'Test disclosure',
            releaseId: 'test',
            profileRevision: 0,
            versions: { questionnaire: 'q1', scoring: 's1', context: 'c1' },
            dimensions: [
                {
                    id: 'rest',
                    label: 'Rest',
                    percentage: 63.25,
                    letter: 'R',
                    answered: 4,
                    total: 4,
                },
            ],
            categories: [],
            contextDimensions: [
                {
                    id: 'movement',
                    label: 'Movement',
                    percentage: 42,
                    letter: 'T',
                    answered: 4,
                    total: 4,
                    meaning: 'Test context',
                    pair: [],
                },
            ],
            body: {
                variant: 'medium',
                source: 'default',
                reason: null,
                bmi: null,
                ageAtMeasurementDays: null,
                ageAtMeasurementMonths: null,
                ageAtMeasurementYears: null,
                ageMethod: 'date-of-birth',
                referenceId: 'test',
            },
            artwork: {
                url: '/test.webp',
                width: 100,
                height: 100,
                alt: 'Test Mimu',
            },
        },
    };
}
describe('weekly graph snapshots', () => {
    it('uses recorded percentages and leaves unresolved and legacy context values empty', () => {
        const record = week('2026-10-05');
        expect(trendValue(record, 'rest')).toBe(63.25);
        expect(trendValue(record, 'movement')).toBe(42);
        expect(trendValue(record, 'access')).toBeNull();
        record.result.dimensions[0].letter = null;
        expect(trendValue(record, 'rest')).toBeNull();
    });
    it('inserts the selected preview once in date order, replacing its saved week', () => {
        const old = week('2026-10-12', true);
        const preview = { ...week('2026-10-12'), id: 'preview' };
        expect(
            trendWeeks([old, week('2026-10-05')], preview).map((w) => w.id),
        ).toEqual(['2026-10-05', 'preview']);
    });
    it('breaks at missing weeks, missing values, incompatible rules and sample boundaries', () => {
        const a = week('2026-10-05', true);
        const b = week('2026-10-12', true);
        const c = week('2026-10-19');
        const d = week('2026-11-02');
        const e = week('2026-11-09');
        e.result.dimensions[0].letter = null;
        const f = week('2026-11-16');
        const g = week('2026-11-23');
        g.result.versions.scoring = 's2';
        const h = week('2026-11-30');
        h.result.versions.questionnaire = 'q2';
        expect(
            trendSegments([a, b, c, d, e, f, g, h], 'rest').map((s) =>
                s.map((w) => w.id),
            ),
        ).toEqual([[a.id, b.id], [c.id], [d.id], [f.id], [g.id], [h.id]]);
        const contextChange = week('2026-10-19', true);
        contextChange.result.versions.context = 'c2';
        expect(
            trendSegments([a, b, contextChange], 'movement').map(
                (s) => s.length,
            ),
        ).toEqual([2, 1]);
        expect(
            trendSegments([a, b, contextChange], 'rest').map((s) => s.length),
        ).toEqual([3]);
    });
});

it('separates release 3 and release 4 even when scoring is unchanged', () => {
    const older = week('2026-11-02');
    const newer = week('2026-11-09');
    older.result.versions.questionnaire = '1.1.0-demo.2';
    newer.result.versions.questionnaire = '1.2.0-demo.1';
    expect(
        trendSegments([older, newer], 'rest').map((segment) => segment.length),
    ).toEqual([1, 1]);
    expect(
        trendSegments([older, newer], 'movement').map(
            (segment) => segment.length,
        ),
    ).toEqual([1, 1]);
});

it('keeps form trends continuous and separates context trends at the release 5 letter change', () => {
    const older = week('2026-11-02');
    const newer = week('2026-11-09');
    older.result.versions.context = '1.0.0-demo.1';
    newer.result.versions.context = '2.0.0-demo.1';
    newer.result.contextDimensions[0].letter = 'H';
    expect(trendValue(older, 'movement')).toBe(trendValue(newer, 'movement'));
    expect(
        trendSegments([older, newer], 'movement').map((s) => s.length),
    ).toEqual([1, 1]);
    expect(trendSegments([older, newer], 'rest').map((s) => s.length)).toEqual([
        2,
    ]);
});
