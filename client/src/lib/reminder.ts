import type { Preferences } from '../../../shared/contracts';
import { reminderCalendar } from '../../../shared/reminder';

function resolvedZone(timeZone: string | null | undefined): string {
    if (timeZone) return timeZone;
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
        return 'UTC';
    }
}

/** The time now as HH:MM in the person's time zone. */
export function localClock(
    timeZone?: string | null,
    now: Date = new Date(),
): string {
    const format = (zone: string) =>
        new Intl.DateTimeFormat('en-GB', {
            timeZone: zone,
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        }).format(now);
    try {
        return format(resolvedZone(timeZone));
    } catch {
        return format('UTC');
    }
}

/** Saves the daily reminder as an .ics file the person adds to a calendar. */
export function downloadReminder(
    preferences: Pick<Preferences, 'reminderTime' | 'timeZone'>,
    startDay: string,
): void {
    const text = reminderCalendar({
        time: preferences.reminderTime,
        timeZone: resolvedZone(preferences.timeZone),
        startDay,
        origin: window.location.origin,
    });
    const url = URL.createObjectURL(
        new Blob([text], { type: 'text/calendar;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'miru-check-in-reminder.ics';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
}
