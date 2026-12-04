import { describe, expect, it } from 'vitest';
import {
    addDays,
    calendarDay,
    daysBetween,
    groupEntriesByWeek,
    weekRange,
} from '../../../../shared/dates';

describe('shared date and dynamic week-grouping helpers', () => {
    it('computes calendar days, offsets, and day differences', () => {
        expect(calendarDay('2026-11-18') - calendarDay('2026-11-16')).toBe(2);
        expect(addDays('2026-11-16', -7)).toBe('2026-11-09');
        expect(daysBetween('2026-11-09', '2026-11-16')).toBe(7);
        expect(daysBetween('2026-11-01', '2026-11-12')).toBe(11);
    });

    it('groups entries dynamically by weekStartsOn without storing week_start', () => {
        // 2026-11-15 is Sunday, 2026-11-16 is Monday, 2026-11-18 is Wednesday.
        const entries = [
            { id: 'wed', entryDate: '2026-11-18' },
            { id: 'mon', entryDate: '2026-11-16' },
            { id: 'sun', entryDate: '2026-11-15' },
        ];

        // Monday start (1): Nov 16-22 has [wed, mon]; Nov 9-15 has [sun].
        const mondayGroups = groupEntriesByWeek(entries, 1);
        expect(mondayGroups).toEqual([
            {
                weekStart: '2026-11-16',
                weekEnd: '2026-11-22',
                items: [entries[0], entries[1]],
            },
            {
                weekStart: '2026-11-09',
                weekEnd: '2026-11-15',
                items: [entries[2]],
            },
        ]);

        // Sunday start (0): Nov 15-21 has all three [wed, mon, sun].
        const sundayGroups = groupEntriesByWeek(entries, 0);
        expect(sundayGroups).toEqual([
            {
                weekStart: '2026-11-15',
                weekEnd: '2026-11-21',
                items: entries,
            },
        ]);

        expect(weekRange('2026-11-18', 1)).toEqual({
            weekStart: '2026-11-16',
            weekEnd: '2026-11-22',
        });
    });
});
