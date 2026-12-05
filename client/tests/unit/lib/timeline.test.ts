import { describe, expect, it } from 'vitest';
import {
    COMPRESS_AFTER_DAYS,
    DAY_SPACING,
    GAP_HEIGHT,
    layoutTimeline,
    recallWindow,
} from '../../../src/lib/timeline';

const entries = (...dates: string[]) =>
    dates.map((entryDate, index) => ({ id: String(index), entryDate }));

describe('layoutTimeline', () => {
    it('puts newer days higher and keeps the order of dates', () => {
        const line = layoutTimeline(
            entries('2026-12-01', '2026-12-05', '2026-12-03', '2026-11-02'),
            1,
        );
        const dates = line.items.map((item) => item.entry.entryDate);
        expect(dates).toEqual([
            '2026-12-05',
            '2026-12-03',
            '2026-12-01',
            '2026-11-02',
        ]);
        const ys = line.items.map((item) => item.y);
        expect([...ys].sort((a, b) => a - b)).toEqual(ys);
        expect(ys[1]! - ys[0]!).toBe(2 * DAY_SPACING);
    });

    it('alternates sides at the same distance from the line', () => {
        const sides = layoutTimeline(
            entries('2026-12-05', '2026-12-04', '2026-12-03'),
            1,
        ).items.map((item) => item.side);
        expect(sides).toEqual(['left', 'right', 'left']);
    });

    it('folds a 30 day gap into one short segment', () => {
        const line = layoutTimeline(entries('2026-12-31', '2026-12-01'), 1);
        expect(line.gaps).toEqual([
            { top: line.items[0]!.y, bottom: line.items[1]!.y, days: 30 },
        ]);
        expect(line.items[1]!.y - line.items[0]!.y).toBe(GAP_HEIGHT);
        const week = layoutTimeline(
            entries('2026-12-08', `2026-12-0${8 - COMPRESS_AFTER_DAYS}`),
            1,
        );
        expect(week.gaps).toEqual([]);
    });

    it('labels each week by the chosen start day', () => {
        const monday = layoutTimeline(entries('2026-12-07', '2026-12-06'), 1);
        expect(monday.weeks.map((week) => week.weekStart)).toEqual([
            '2026-12-07',
            '2026-11-30',
        ]);
        const sunday = layoutTimeline(entries('2026-12-07', '2026-12-06'), 0);
        expect(sunday.weeks.map((week) => week.weekStart)).toEqual([
            '2026-12-06',
        ]);
    });

    it('highlights exactly the entry day and the 6 days before it', () => {
        expect(recallWindow('2026-12-10')).toEqual({
            from: '2026-12-04',
            to: '2026-12-10',
        });
        const line = layoutTimeline(entries('2026-12-10', '2026-12-01'), 1);
        const top = line.yForDay('2026-12-10');
        const bottom = line.yForDay('2026-12-04');
        expect(top).toBe(line.items[0]!.y);
        expect(bottom).toBeGreaterThan(top);
        expect(bottom).toBeLessThan(line.items[1]!.y);
        expect(line.height).toBeGreaterThan(line.yForDay('2026-11-25'));
    });
});
