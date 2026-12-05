/** The time a new reminder starts at, in the person's own time zone. */
export const DEFAULT_REMINDER_TIME = '19:00';
export const REMINDER_TITLE = "Mimu's wondering how your day went";
export const REMINDER_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const START_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Escapes text for an iCalendar TEXT value. */
function icsText(value: string): string {
    return value
        .replaceAll('\r\n', '\n')
        .replaceAll('\r', '\n')
        .replaceAll('\\', '\\\\')
        .replaceAll(';', '\\;')
        .replaceAll(',', '\\,')
        .replaceAll('\n', '\\n');
}

/** Folds a content line at 75 octets, as iCalendar requires. */
function fold(line: string): string {
    const bytes = new TextEncoder().encode(line);
    if (bytes.length <= 75) return line;
    const parts: string[] = [];
    let current = '';
    let size = 0;
    for (const char of line) {
        const width = new TextEncoder().encode(char).length;
        const limit = parts.length ? 74 : 75;
        if (size + width > limit) {
            parts.push(current);
            current = '';
            size = 0;
        }
        current += char;
        size += width;
    }
    parts.push(current);
    return parts.join('\r\n ');
}

function stamp(date: Date): string {
    return date
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d{3}/, '');
}

export type ReminderCalendarInput = {
    /** HH:MM floating local time on the device clock. */
    time: string;
    /** The first day the reminder appears, as YYYY-MM-DD. */
    startDay: string;
    /** The site origin the event links back to. */
    origin: string;
    now?: Date;
};

/**
 * Builds one daily calendar event in RFC 5545 floating local time that links
 * to a new check-in. Floating time stays valid without a VTIMEZONE block and
 * follows the device's clock across travel.
 */
export function reminderCalendar(input: ReminderCalendarInput): string {
    if (!REMINDER_TIME_PATTERN.test(input.time))
        throw new Error(`Reminder time must be HH:MM, got ${input.time}.`);
    if (!START_DAY_PATTERN.test(input.startDay))
        throw new Error(
            `Reminder startDay must be YYYY-MM-DD, got ${input.startDay}.`,
        );
    const [hour, minute] = input.time.split(':');
    const start = `${input.startDay.replaceAll('-', '')}T${hour}${minute}00`;
    const link = `${input.origin.replace(/\/$/, '')}/checkin`;
    const host = new URL(link).host;
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Miru//Check-in reminder//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        `UID:checkin-reminder@${host}`,
        `DTSTAMP:${stamp(input.now ?? new Date())}`,
        `DTSTART:${start}`,
        'DURATION:PT10M',
        'RRULE:FREQ=DAILY',
        `SUMMARY:${icsText(REMINDER_TITLE)}`,
        `DESCRIPTION:${icsText(`A few quiet minutes to check in: ${link}`)}`,
        `URL:${link}`,
        'TRANSP:TRANSPARENT',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${icsText(REMINDER_TITLE)}`,
        'TRIGGER:PT0M',
        'END:VALARM',
        'END:VEVENT',
        'END:VCALENDAR',
    ];
    return lines.map(fold).join('\r\n') + '\r\n';
}

/**
 * Whether the in-app nudge shows: the reminder is on, its time has come
 * today and nothing is saved for today yet.
 */
export function reminderDue(input: {
    enabled: boolean;
    time: string;
    /** HH:MM now, in the person's time zone. */
    clock: string;
    checkedInToday: boolean;
}): boolean {
    return input.enabled && !input.checkedInToday && input.clock >= input.time;
}
