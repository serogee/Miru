import { ServiceError } from './errors.ts';

const dayMs = 86_400_000;
export function calendarDay(value: string): number {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
        throw new ServiceError('VALIDATION', 'Enter a valid calendar date.');
    const [year, month, day] = value.split('-').map(Number);
    const time = Date.UTC(year, month - 1, day);
    if (new Date(time).toISOString().slice(0, 10) !== value)
        throw new ServiceError('VALIDATION', 'Enter a valid calendar date.');
    return time / dayMs;
}
export function today(now = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(now);
}
export function addDays(value: string, days: number): string {
    return new Date((calendarDay(value) + days) * dayMs)
        .toISOString()
        .slice(0, 10);
}
export function completedYears(birth: string, at: string): number {
    return (
        Number(at.slice(0, 4)) -
        Number(birth.slice(0, 4)) -
        (at.slice(5) < birth.slice(5) ? 1 : 0)
    );
}
export function weekRange(
    day: string,
    weekStartsOn: number,
): { weekStart: string; weekEnd: string } {
    const dayNumber = calendarDay(day);
    const weekday = new Date(dayNumber * dayMs).getUTCDay();
    const weekStart = addDays(day, -((weekday - weekStartsOn + 7) % 7));
    return { weekStart, weekEnd: addDays(weekStart, 6) };
}
