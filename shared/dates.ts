export const DAY_MS = 86_400_000;

export function calendarDay(value: string): number {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new RangeError('Enter a valid calendar date.');
    }
    const [year, month, day] = value.split('-').map(Number);
    const time = Date.UTC(year, month - 1, day);
    if (new Date(time).toISOString().slice(0, 10) !== value) {
        throw new RangeError('Enter a valid calendar date.');
    }
    return time / DAY_MS;
}

export function addDays(value: string, days: number): string {
    return new Date((calendarDay(value) + days) * DAY_MS)
        .toISOString()
        .slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
    return calendarDay(b) - calendarDay(a);
}

export function weekRange(
    day: string,
    weekStartsOn: number,
): { weekStart: string; weekEnd: string } {
    const dayNumber = calendarDay(day);
    const weekday = new Date(dayNumber * DAY_MS).getUTCDay();
    const weekStart = addDays(day, -((weekday - weekStartsOn + 7) % 7));
    return { weekStart, weekEnd: addDays(weekStart, 6) };
}

export type WeekGroup<T> = {
    weekStart: string;
    weekEnd: string;
    items: T[];
};

export function groupEntriesByWeek<T extends { entryDate: string }>(
    items: T[],
    weekStartsOn: number,
): WeekGroup<T>[] {
    const groups: WeekGroup<T>[] = [];
    const byWeek = new Map<string, WeekGroup<T>>();
    for (const item of items) {
        const range = weekRange(item.entryDate, weekStartsOn);
        let group = byWeek.get(range.weekStart);
        if (!group) {
            group = {
                weekStart: range.weekStart,
                weekEnd: range.weekEnd,
                items: [],
            };
            byWeek.set(range.weekStart, group);
            groups.push(group);
        }
        group.items.push(item);
    }
    return groups;
}
