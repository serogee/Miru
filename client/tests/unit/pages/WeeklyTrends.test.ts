// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Reflection } from '../../../../shared/contracts';
import {
    WeeklyTrends,
    recordScale,
    trendPlotValue,
    trendScale,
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

describe('T-scores, hideScore, and release/scale separation', () => {
    afterEach(() => {
        cleanup();
    });

    function tWeek(
        date: string,
        releaseId: string,
        tScore: number,
        normBand: string | null = null,
    ): Reflection {
        const record = week(date);
        record.result.releaseId = releaseId;
        record.result.dimensions[0] = {
            id: 'rest',
            label: 'Rest',
            percentage: null,
            letter: tScore < 55 ? 'R' : 'S',
            answered: 4,
            total: 4,
            rawScore: 8,
            tScore,
            standardError: 2.9,
            normBand,
        };
        record.result.contextDimensions[0].hideScore = true;
        return record;
    }

    it('returns T-scores, hides hideScore dimensions, and breaks between pediatric and adult releases', () => {
        const teen = tWeek('2026-11-02', 'miru-weekly-v1-pediatric', 52.9);
        const adult = tWeek('2026-11-09', 'miru-weekly-v1-adult', 54.8);
        expect(trendValue(teen, 'rest')).toBe(52.9);
        expect(trendScale(teen, 'rest')).toBe('t-score');
        expect(recordScale(teen)).toBe('t-score');
        expect(trendValue(teen, 'movement')).toBeNull();
        expect(trendScale(teen, 'movement')).toBeNull();
        expect(
            trendSegments([teen, adult], 'rest').map((s) => s.length),
        ).toEqual([1, 1]);
    });

    it('separates percentage and T-score histories with a scale toggle and hides hideScore context categories', () => {
        const legacy = week('2026-11-02');
        legacy.result.releaseId = 'miru-weekly-demo-7';
        const modern = tWeek(
            '2026-11-09',
            'miru-weekly-v1-adult',
            57.2,
            'Mild',
        );

        expect(
            trendSegments([legacy, modern], 'rest', 't-score').map((s) =>
                s.map((w) => w.id),
            ),
        ).toEqual([['2026-11-09']]);
        expect(
            trendSegments([legacy, modern], 'rest', 'percentage').map((s) =>
                s.map((w) => w.id),
            ),
        ).toEqual([['2026-11-02']]);

        render(
            createElement(WeeklyTrends, {
                items: [legacy, modern],
                current: modern,
                hasEarlier: false,
                loadEarlier: async () => {},
                busy: false,
            }),
        );

        expect(screen.getByText('Weekly T-score trends')).toBeTruthy();
        expect(screen.getByText('T 57 (± 3 SE) | S')).toBeTruthy();
        expect(screen.queryByText(/Mild/)).toBeNull();
        expect(screen.queryByRole('button', { name: 'Movement' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Percentages' }));
        expect(screen.getByText('Weekly response trends')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Movement' })).toBeTruthy();
    });
    it('plots T-scores so up points to the high letter, while text keeps the raw T', () => {
        const adult = tWeek(
            '2026-11-09',
            'miru-weekly-v1-adult',
            65,
            'Moderate',
        );
        adult.result.dimensions[0].orientation = 'low';
        const teen = tWeek('2026-11-02', 'miru-weekly-v1-pediatric', 62);
        teen.result.dimensions[0] = {
            ...teen.result.dimensions[0],
            id: 'feelings',
            label: 'Feelings',
            letter: 'P',
            orientation: 'high',
        };
        const unoriented = tWeek('2026-11-16', 'miru-weekly-v1-adult', 65);

        expect(trendValue(adult, 'rest')).toBe(65);
        expect(trendPlotValue(adult, 'rest')).toBe(35);
        expect(trendPlotValue(teen, 'feelings')).toBe(62);
        expect(trendPlotValue(unoriented, 'rest')).toBe(65);

        const { container } = render(
            createElement(WeeklyTrends, {
                items: [adult],
                current: adult,
                hasEarlier: false,
                loadEarlier: async () => {},
                busy: false,
            }),
        );
        const point = container.querySelector(
            '[data-trend-series="rest"] circle',
        )!;
        // The average line sits at y 120, and larger y values are lower.
        expect(Number(point.getAttribute('cy'))).toBe(180);
        expect(point.querySelector('title')!.textContent).toContain('T 65');
        expect(screen.getByText('T 65 (± 3 SE) | S')).toBeTruthy();
        expect(screen.queryByText(/Moderate/)).toBeNull();
        expect(screen.getByText('+3 SD')).toBeTruthy();
        expect(screen.getByText('average')).toBeTruthy();
        expect(screen.getByText(/Up means more rested/)).toBeTruthy();
    });
});
