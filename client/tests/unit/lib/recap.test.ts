import { describe, expect, it } from 'vitest';
import type { Reflection } from '../../../../shared/contracts';
import {
    RECAP_PROMPTS,
    lastWeekRecap,
    recapShifts,
} from '../../../src/lib/recap';

function reflection(
    id: string,
    entryDate: string,
    scores: { rest: number; energy: number },
    sample = false,
): Reflection {
    const dimension = (key: 'rest' | 'energy', label: string) => ({
        id: key,
        label,
        percentage: null,
        letter: 'R',
        answered: 4,
        total: 4,
        rawScore: 8,
        tScore: scores[key],
        standardError: 2.8,
        normBand: null,
    });
    return {
        id,
        entryDate,
        createdAt: entryDate,
        updatedAt: entryDate,
        revision: 1,
        sample,
        sampleEdited: false,
        result: {
            status: 'complete',
            code: 'SPTE',
            contextCode: 'MFA',
            weeklyCode: 'SPTE-MFA',
            name: 'Test Mimu',
            description: 'Test description',
            disclosure: 'Test disclosure',
            releaseId: 'miru-weekly-v1-adult',
            profileRevision: 0,
            versions: { questionnaire: '1.0.0', scoring: '1.0.0' },
            methods: { rest: 'promis-sum-t@1', energy: 'promis-sum-t@1' },
            dimensions: [
                dimension('rest', 'Rest'),
                dimension('energy', 'Energy'),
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
    } as Reflection;
}

// Weeks start on Monday: this week is Dec 7 to 13, last week Nov 30 to Dec 6.
const TODAY = '2026-12-09';
const even = { rest: 50, energy: 55 };

describe('lastWeekRecap', () => {
    it('has no recap when last week holds no saved check-in', () => {
        const items = [
            reflection('this-week', '2026-12-08', even),
            reflection('sample', '2026-12-02', even, true),
            reflection('older', '2026-11-24', even),
        ];
        expect(lastWeekRecap(items, TODAY, 1)).toBeNull();
        expect(lastWeekRecap([], TODAY, 1)).toBeNull();
    });

    it('collects only last week, oldest first', () => {
        const recap = lastWeekRecap(
            [
                reflection('fri', '2026-12-04', even),
                reflection('this-week', '2026-12-07', even),
                reflection('mon', '2026-11-30', even),
                reflection('older', '2026-11-29', even),
            ],
            TODAY,
            1,
        );
        expect(recap?.weekStart).toBe('2026-11-30');
        expect(recap?.weekEnd).toBe('2026-12-06');
        expect(recap?.entries.map((entry) => entry.id)).toEqual(['mon', 'fri']);
        expect(RECAP_PROMPTS).toContain(recap?.prompt);
    });

    it('follows the chosen first day of the week', () => {
        const items = [reflection('sun', '2026-11-29', even)];
        expect(lastWeekRecap(items, TODAY, 1)).toBeNull();
        const recap = lastWeekRecap(items, TODAY, 0);
        expect(recap?.weekStart).toBe('2026-11-29');
        expect(recap?.weekEnd).toBe('2026-12-05');
        expect(recap?.entries.map((entry) => entry.id)).toEqual(['sun']);
    });
});

describe('recapShifts', () => {
    it('never compares check-ins from the same week', () => {
        const items = [
            reflection('mon', '2026-11-30', { rest: 40, energy: 40 }),
            reflection('sat', '2026-12-05', { rest: 60, energy: 62 }),
        ];
        const recap = lastWeekRecap(items, TODAY, 1)!;
        expect(recapShifts(recap, items)).toEqual([]);
    });

    it('lists only shifts past the usual wobble since a week earlier', () => {
        const items = [
            reflection('before', '2026-11-24', { rest: 50, energy: 55 }),
            reflection('sat', '2026-12-05', { rest: 52, energy: 61 }),
        ];
        const recap = lastWeekRecap(items, TODAY, 1)!;
        expect(recapShifts(recap, items)).toEqual([
            { label: 'Energy', fromT: 55, toT: 61, since: '2026-11-24' },
        ]);
    });

    it('skips sample entries when looking for an earlier check-in', () => {
        const items = [
            reflection('sample', '2026-11-24', { rest: 30, energy: 30 }, true),
            reflection('sat', '2026-12-05', { rest: 60, energy: 62 }),
        ];
        const recap = lastWeekRecap(items, TODAY, 1)!;
        expect(recapShifts(recap, items)).toEqual([]);
    });
});

describe('RECAP_PROMPTS', () => {
    it('stays gentle, with no scores, rankings or diagnostic terms', () => {
        for (const prompt of RECAP_PROMPTS)
            expect(prompt).not.toMatch(
                /depress|anxi|disorder|symptom|diagnos|score|best|worst|better than/i,
            );
    });
});
