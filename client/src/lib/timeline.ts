import { addDays, daysBetween, weekRange } from '../../../shared/dates';

/** Vertical pixels for one day between nearby check-ins. */
export const DAY_SPACING = 30;
/** Vertical pixels for a gap longer than a week, whatever its length. */
export const GAP_HEIGHT = 84;
/** Gaps longer than this many days are compressed and faded. */
export const COMPRESS_AFTER_DAYS = 7;
/** Space above the newest check-in. */
export const TOP_PADDING = 40;
/** The recall window each check-in covers: its own day and the 6 before. */
export const WINDOW_DAYS = 7;

export type TimelineItem<T> = {
    entry: T;
    y: number;
    side: 'left' | 'right';
};
export type TimelineGap = { top: number; bottom: number; days: number };
export type TimelineWeek = { y: number; weekStart: string; weekEnd: string };
export type Timeline<T> = {
    items: TimelineItem<T>[];
    gaps: TimelineGap[];
    weeks: TimelineWeek[];
    height: number;
    /** Maps any day to its row on the line, between or beyond check-ins. */
    yForDay: (day: string) => number;
};

/**
 * Lays check-ins on a vertical line, newest at the top. Nearby days keep
 * their real spacing, gaps longer than a week shrink to one faded segment,
 * and Mimus alternate sides at the same distance from the line.
 */
export function layoutTimeline<T extends { entryDate: string }>(
    entries: T[],
    weekStartsOn: number,
): Timeline<T> {
    const sorted = [...entries].sort((a, b) =>
        b.entryDate.localeCompare(a.entryDate),
    );
    const items: TimelineItem<T>[] = [];
    const gaps: TimelineGap[] = [];
    const weeks: TimelineWeek[] = [];
    let y = TOP_PADDING;
    sorted.forEach((entry, index) => {
        if (index > 0) {
            const previous = items[index - 1]!;
            const days = daysBetween(entry.entryDate, previous.entry.entryDate);
            if (days > COMPRESS_AFTER_DAYS) {
                gaps.push({ top: y, bottom: y + GAP_HEIGHT, days });
                y += GAP_HEIGHT;
            } else y += Math.max(days, 1) * DAY_SPACING;
        }
        items.push({ entry, y, side: index % 2 === 0 ? 'left' : 'right' });
        const week = weekRange(entry.entryDate, weekStartsOn);
        if (weeks.at(-1)?.weekStart !== week.weekStart)
            weeks.push({ y, ...week });
    });
    const anchors = items.map((item) => ({
        day: item.entry.entryDate,
        y: item.y,
    }));
    const yForDay = (day: string) => {
        if (!anchors.length) return TOP_PADDING;
        const first = anchors[0]!;
        if (day >= first.day)
            return Math.max(
                0,
                first.y - daysBetween(first.day, day) * DAY_SPACING,
            );
        for (let i = 1; i < anchors.length; i++) {
            const newer = anchors[i - 1]!;
            const older = anchors[i]!;
            if (day >= older.day) {
                const span = daysBetween(older.day, newer.day);
                const along = daysBetween(day, newer.day) / span;
                return newer.y + along * (older.y - newer.y);
            }
        }
        const last = anchors.at(-1)!;
        return last.y + daysBetween(day, last.day) * DAY_SPACING;
    };
    const last = items.at(-1);
    const height = last
        ? Math.max(
              last.y + 120,
              yForDay(addDays(last.entry.entryDate, -(WINDOW_DAYS - 1))) + 24,
          )
        : TOP_PADDING;
    return { items, gaps, weeks, height, yForDay };
}

/** The first and last day of the recall window a check-in covers. */
export function recallWindow(entryDate: string) {
    return { from: addDays(entryDate, -(WINDOW_DAYS - 1)), to: entryDate };
}
