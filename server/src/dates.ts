import {
    addDays as sharedAddDays,
    calendarDay as sharedCalendarDay,
    weekRange as sharedWeekRange,
} from '../../shared/dates.ts';
import { ServiceError } from './errors.ts';

export const DEFAULT_TIME_ZONE = 'UTC';

export function isValidTimeZone(value: unknown): value is string {
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 100) return false;
    try {
        new Intl.DateTimeFormat('en-CA', { timeZone: trimmed }).format(
            new Date(0),
        );
        return true;
    } catch {
        return false;
    }
}

export function normalizeTimeZone(value: unknown): string | null {
    if (value === null || value === undefined || value === '') return null;
    if (!isValidTimeZone(value)) {
        throw new ServiceError('VALIDATION', 'Enter a valid IANA time zone.');
    }
    return value.trim();
}

export function calendarDay(value: string): number {
    try {
        return sharedCalendarDay(value);
    } catch {
        throw new ServiceError('VALIDATION', 'Enter a valid calendar date.');
    }
}
export function today(
    now = new Date(),
    timeZone: string | null | undefined = DEFAULT_TIME_ZONE,
): string {
    const resolved =
        timeZone && isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: resolved,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(now);
}
export function addDays(value: string, days: number): string {
    calendarDay(value);
    return sharedAddDays(value, days);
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
    calendarDay(day);
    return sharedWeekRange(day, weekStartsOn);
}
