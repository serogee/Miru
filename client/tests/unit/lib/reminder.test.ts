import { describe, expect, it } from 'vitest';
import { PreferencesSchema } from '../../../../shared/contracts';
import {
    DEFAULT_REMINDER_TIME,
    REMINDER_TITLE,
    reminderCalendar,
    reminderDue,
} from '../../../../shared/reminder';
import { localClock } from '../../../src/lib/reminder';

const NOW = new Date('2026-12-05T10:15:00Z');

describe('reminderCalendar', () => {
    const ics = reminderCalendar({
        time: '19:30',
        timeZone: 'Asia/Manila',
        startDay: '2026-12-05',
        origin: 'https://miru.example/',
        now: NOW,
    });
    const lines = ics.split('\r\n');

    it('is one daily event at the chosen time in the chosen time zone', () => {
        expect(lines[0]).toBe('BEGIN:VCALENDAR');
        expect(lines).toContain('X-WR-TIMEZONE:Asia/Manila');
        expect(lines).toContain('DTSTART;TZID=Asia/Manila:20261205T193000');
        expect(lines).toContain('RRULE:FREQ=DAILY');
        expect(lines).toContain('DTSTAMP:20261205T101500Z');
        expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(1);
        expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    });

    it("says Mimu's wondering and links to a new check-in", () => {
        expect(lines).toContain(`SUMMARY:${REMINDER_TITLE}`);
        expect(lines).toContain('URL:https://miru.example/checkin');
        expect(ics.replaceAll('\r\n ', '')).toContain(
            'A few quiet minutes to check in: https://miru.example/checkin',
        );
        expect(lines).toContain('UID:checkin-reminder@miru.example');
    });

    it('keeps every line within 75 octets and uses CRLF only', () => {
        for (const line of lines)
            expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(
                75,
            );
        expect(ics.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
    });

    it('floats with the device when no time zone is known', () => {
        const floating = reminderCalendar({
            time: '07:05',
            timeZone: null,
            startDay: '2027-01-02',
            origin: 'https://miru.example',
            now: NOW,
        }).split('\r\n');
        expect(floating).toContain('DTSTART:20270102T070500');
        expect(floating.some((line) => line.includes('TZID'))).toBe(false);
    });

    it('refuses a time that is not HH:MM', () => {
        expect(() =>
            reminderCalendar({
                time: '7pm',
                timeZone: 'UTC',
                startDay: '2026-12-05',
                origin: 'https://miru.example',
            }),
        ).toThrow();
    });
});

describe('reminderDue', () => {
    it('is off by default', () => {
        const defaults = PreferencesSchema.parse({
            weekStartsOn: 1,
            reducedMotion: false,
            suggestions: false,
        });
        expect(defaults.reminderEnabled).toBe(false);
        expect(defaults.reminderTime).toBe(DEFAULT_REMINDER_TIME);
        expect(
            reminderDue({
                enabled: defaults.reminderEnabled,
                time: defaults.reminderTime,
                clock: '23:59',
                checkedInToday: false,
            }),
        ).toBe(false);
    });

    it('waits for the reminder time and stops once today is saved', () => {
        const due = (clock: string, checkedInToday = false) =>
            reminderDue({
                enabled: true,
                time: '19:00',
                clock,
                checkedInToday,
            });
        expect(due('18:59')).toBe(false);
        expect(due('19:00')).toBe(true);
        expect(due('22:30')).toBe(true);
        expect(due('22:30', true)).toBe(false);
    });
});

describe('localClock', () => {
    it('reads the time in the given time zone', () => {
        expect(localClock('Asia/Manila', NOW)).toBe('18:15');
        expect(localClock('America/New_York', NOW)).toBe('05:15');
        expect(localClock('Not/AZone', NOW)).toBe('10:15');
    });
});
