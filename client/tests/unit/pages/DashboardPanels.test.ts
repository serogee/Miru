// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import type { Reflection } from '../../../../shared/contracts';
import {
    ComparePanel,
    MEANINGFUL_TSCORE_CHANGE,
    MIN_COMPARE_DAYS,
    ResultDetails,
    compareTScoreShifts,
} from '../../../src/pages/DashboardPanels';

function tReflection(
    id: string,
    weekStart: string,
    releaseId: string,
    scores: { rest: number; energy: number },
): Reflection {
    return {
        id,
        weekStart,
        weekEnd: weekStart,
        createdAt: weekStart,
        updatedAt: weekStart,
        revision: 1,
        sample: false,
        sampleEdited: false,
        result: {
            status: 'complete',
            code: 'SPTE',
            contextCode: 'MFA',
            weeklyCode: 'SPTE-MFA',
            name: 'Test Mimu',
            description: 'Test description',
            disclosure: 'Test disclosure',
            releaseId,
            profileRevision: 0,
            versions: { questionnaire: '1.0.0', scoring: '1.0.0' },
            methods: { rest: 'promis-sum-t@1', energy: 'promis-sum-t@1' },
            dimensions: [
                {
                    id: 'rest',
                    label: 'Rest',
                    percentage: null,
                    letter: scores.rest < 55 ? 'R' : 'S',
                    answered: 4,
                    total: 4,
                    rawScore: 8,
                    tScore: scores.rest,
                    standardError: 2.9,
                    normBand: null,
                },
                {
                    id: 'energy',
                    label: 'Energy',
                    percentage: null,
                    letter: scores.energy < 55 ? 'E' : 'D',
                    answered: 4,
                    total: 4,
                    rawScore: 14,
                    tScore: scores.energy,
                    standardError: 2.6,
                    normBand: scores.energy >= 60 ? 'Moderate' : 'Mild',
                },
            ],
            categories: [],
            contextDimensions: [],
            body: {
                variant: 'medium',
                source: 'default',
                reason: null,
                bmi: null,
                ageAtMeasurementDays: null,
                ageAtMeasurementMonths: null,
                ageAtMeasurementYears: 20,
                ageMethod: 'date-of-birth',
                referenceId: 'test',
            },
            rig: { code: 'SPTE', build: 'medium', alt: 'Test Mimu' },
        },
    };
}

describe('DashboardPanels PROMIS precision and comparisons', () => {
    afterEach(() => {
        cleanup();
    });

    it('shows rounded T-score, SE, and normBand in ResultDetails', () => {
        const record = tReflection('r1', '2026-11-16', 'miru-weekly-v1-adult', {
            rest: 52.7,
            energy: 62.7,
        });
        render(
            createElement(
                MemoryRouter,
                null,
                createElement(ResultDetails, { record }),
            ),
        );
        expect(
            screen.getByText('T 53 (± 3 SE) | average is 50 | R'),
        ).toBeTruthy();
        expect(
            screen.getByText('T 63 (± 3 SE) | average is 50 | Moderate | D'),
        ).toBeTruthy();
    });

    it('gates T-score comparisons to same-release entries at least 7 days apart and flags shifts >= 4 points', () => {
        expect(MEANINGFUL_TSCORE_CHANGE).toBe(4);
        expect(MIN_COMPARE_DAYS).toBe(7);

        const week1 = tReflection('w1', '2026-11-02', 'miru-weekly-v1-adult', {
            rest: 50.1,
            energy: 55.1,
        });
        const closeEntry = tReflection(
            'w-close',
            '2026-11-07',
            'miru-weekly-v1-adult',
            { rest: 56.7, energy: 60.7 },
        );
        const week2 = tReflection('w2', '2026-11-09', 'miru-weekly-v1-adult', {
            rest: 52.7,
            energy: 60.7,
        });
        const teenWeek = tReflection(
            'w-teen',
            '2026-11-09',
            'miru-weekly-v1-pediatric',
            { rest: 52.9, energy: 60.7 },
        );

        expect(compareTScoreShifts(week2, teenWeek)).toBeNull();
        expect(compareTScoreShifts(closeEntry, week1)).toEqual({
            kind: 'too-close',
        });

        const ready = compareTScoreShifts(week2, week1);
        expect(ready).toEqual({
            kind: 'ready',
            rows: [
                {
                    id: 'rest',
                    label: 'Rest',
                    fromT: 50,
                    toT: 53,
                    delta: 3,
                    likelyRealShift: false,
                },
                {
                    id: 'energy',
                    label: 'Energy',
                    fromT: 55,
                    toT: 61,
                    delta: 6,
                    likelyRealShift: true,
                },
            ],
        });

        render(
            createElement(
                MemoryRouter,
                null,
                createElement(ComparePanel, {
                    current: week2,
                    items: [week1, week2],
                }),
            ),
        );
        expect(screen.getByText('T 50 to T 53 (+3 T)')).toBeTruthy();
        expect(
            screen.getByText('T 55 to T 61 (+6 T) | Likely a real shift'),
        ).toBeTruthy();
        expect(
            screen.getByText(
                /a change of 4 or more T-score points is likely a real shift/i,
            ),
        ).toBeTruthy();
    });
});
