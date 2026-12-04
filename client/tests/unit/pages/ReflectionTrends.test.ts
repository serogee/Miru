// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Reflection } from '../../../../shared/contracts';
import {
    ReflectionTrends,
    recordScale,
    trendEdges,
    trendEntries,
    trendPlotValue,
    trendScale,
    trendSegments,
    trendValue,
} from '../../../src/pages/ReflectionTrends';

function entry(date: string, sample = false): Reflection {
    return {
        id: date,
        entryDate: date,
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

describe('daily reflection trend graphs', () => {
    afterEach(() => {
        cleanup();
    });

    it('uses recorded percentages and leaves unresolved and legacy context values empty', () => {
        const record = entry('2026-10-05');
        expect(trendValue(record, 'rest')).toBe(63.25);
        expect(trendValue(record, 'movement')).toBe(42);
        expect(trendValue(record, 'access')).toBeNull();
        record.result.dimensions[0].letter = null;
        expect(trendValue(record, 'rest')).toBeNull();
    });

    it('inserts the selected preview once in date order, replacing its saved day', () => {
        const old = entry('2026-10-12', true);
        const preview = { ...entry('2026-10-12'), id: 'preview' };
        expect(
            trendEntries([old, entry('2026-10-05')], preview).map((w) => w.id),
        ).toEqual(['2026-10-05', 'preview']);
    });

    it('draws solid segments for <= 7-day steps, dotted gap segments for > 7-day steps, and breaks across incompatible rules or sample boundaries', () => {
        const a = entry('2026-10-01', true);
        const b = entry('2026-10-04', true); // 3 days -> solid
        const c = entry('2026-10-15', true); // 11 days -> gap (dotted)
        const d = entry('2026-10-18', false); // sample -> user boundary -> break!
        const e = entry('2026-10-25', false); // 7 days -> solid
        const f = entry('2026-11-05', false); // 11 days -> gap (dotted)
        const g = entry('2026-11-08', false);
        g.result.versions.scoring = 's2'; // scoring change -> break!

        expect(
            trendEdges([a, b, c, d, e, f, g], 'rest').map((edge) => ({
                from: edge.from.entryDate,
                to: edge.to.entryDate,
                kind: edge.kind,
                gapDays: edge.gapDays,
            })),
        ).toEqual([
            {
                from: '2026-10-01',
                to: '2026-10-04',
                kind: 'solid',
                gapDays: 3,
            },
            {
                from: '2026-10-04',
                to: '2026-10-15',
                kind: 'gap',
                gapDays: 11,
            },
            {
                from: '2026-10-18',
                to: '2026-10-25',
                kind: 'solid',
                gapDays: 7,
            },
            {
                from: '2026-10-25',
                to: '2026-11-05',
                kind: 'gap',
                gapDays: 11,
            },
        ]);

        const { container } = render(
            createElement(ReflectionTrends, {
                items: [a, b, c],
                current: c,
                hasEarlier: false,
                loadEarlier: async () => {},
                busy: false,
            }),
        );
        const solidPaths = container.querySelectorAll(
            'path[data-trend-segment="solid"]',
        );
        const gapPaths = container.querySelectorAll(
            'path[data-trend-segment="gap"]',
        );
        expect(solidPaths.length).toBe(1);
        expect(gapPaths.length).toBe(1);
        expect(gapPaths[0]!.getAttribute('stroke-dasharray')).toBe('3 4');
        expect(gapPaths[0]!.getAttribute('stroke-opacity')).toBe('0.45');
        expect(screen.getByText('> 7 days apart')).toBeTruthy();
    });

    it('breaks trendSegments at > 7 days, missing values, incompatible rules and sample boundaries', () => {
        const a = entry('2026-10-05', true);
        const b = entry('2026-10-12', true);
        const c = entry('2026-10-19');
        const d = entry('2026-11-02');
        const e = entry('2026-11-09');
        e.result.dimensions[0].letter = null;
        const f = entry('2026-11-16');
        const g = entry('2026-11-23');
        g.result.versions.scoring = 's2';
        const h = entry('2026-11-30');
        h.result.versions.questionnaire = 'q2';
        expect(
            trendSegments([a, b, c, d, e, f, g, h], 'rest').map((s) =>
                s.map((w) => w.id),
            ),
        ).toEqual([[a.id, b.id], [c.id], [d.id], [f.id], [g.id], [h.id]]);
    });
});

describe('T-scores, hideScore, and release/scale separation', () => {
    afterEach(() => {
        cleanup();
    });

    function tEntry(
        date: string,
        releaseId: string,
        tScore: number,
        normBand: string | null = null,
    ): Reflection {
        const record = entry(date);
        record.result.releaseId = releaseId;
        record.result.dimensions[0] = {
            id: 'rest',
            label: 'Rest',
            percentage: null,
            letter: Math.round(tScore) < 55 ? 'R' : 'S',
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
        const teen = tEntry('2026-11-02', 'miru-weekly-v1-pediatric', 52.9);
        const adult = tEntry('2026-11-09', 'miru-weekly-v1-adult', 54.8);
        expect(trendValue(teen, 'rest')).toBe(52.9);
        expect(trendScale(teen, 'rest')).toBe('t-score');
        expect(recordScale(teen)).toBe('t-score');
        expect(trendValue(teen, 'movement')).toBeNull();
        expect(trendScale(teen, 'movement')).toBeNull();
        expect(trendEdges([teen, adult], 'rest')).toEqual([]);
    });

    it('separates percentage and T-score histories with a scale toggle and hides hideScore context categories', () => {
        const legacy = entry('2026-11-02');
        legacy.result.releaseId = 'miru-weekly-demo-7';
        const modern = tEntry(
            '2026-11-09',
            'miru-weekly-v1-adult',
            57.2,
            'Mild',
        );

        render(
            createElement(ReflectionTrends, {
                items: [legacy, modern],
                current: modern,
                hasEarlier: false,
                loadEarlier: async () => {},
                busy: false,
            }),
        );

        expect(screen.getByText('PROMIS T-scores by date')).toBeTruthy();
        expect(screen.getAllByText('T 57 (± 3 SE) | S').length).toBeGreaterThan(
            0,
        );
        expect(screen.queryByText(/Mild/)).toBeNull();
        expect(screen.queryByRole('button', { name: 'Movement' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Percentages' }));
        expect(screen.getByText('Category percentages by date')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Movement' })).toBeTruthy();
    });

    it('plots T-scores so up points to the high letter, while text keeps the raw T and SE without normBand', () => {
        const adult = tEntry(
            '2026-11-09',
            'miru-weekly-v1-adult',
            65,
            'Moderate',
        );
        adult.result.dimensions[0].orientation = 'low';
        const teen = tEntry('2026-11-02', 'miru-weekly-v1-pediatric', 62);
        teen.result.dimensions[0] = {
            ...teen.result.dimensions[0],
            id: 'feelings',
            label: 'Feelings',
            letter: 'P',
            orientation: 'high',
        };
        const unoriented = tEntry('2026-11-16', 'miru-weekly-v1-adult', 65);

        expect(trendValue(adult, 'rest')).toBe(65);
        expect(trendPlotValue(adult, 'rest')).toBe(35);
        expect(trendPlotValue(teen, 'feelings')).toBe(62);
        expect(trendPlotValue(unoriented, 'rest')).toBe(65);

        const { container } = render(
            createElement(ReflectionTrends, {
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
        expect(Number(point.getAttribute('cy'))).toBe(180);
        expect(point.querySelector('title')!.textContent).toContain('T 65');
        expect(screen.getAllByText('T 65 (± 3 SE) | S').length).toBeGreaterThan(
            0,
        );
        expect(screen.queryByText(/Moderate/)).toBeNull();
        expect(screen.getByText('+3 SD')).toBeTruthy();
        expect(screen.getByText('average')).toBeTruthy();
        expect(screen.getByText(/Up means more rested/)).toBeTruthy();
    });
});
