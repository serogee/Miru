import type { Reflection } from '../../../shared/contracts';
import { addDays, weekRange } from '../../../shared/dates';
import {
    compareTScoreShifts,
    defaultCompareEntry,
} from '../pages/DashboardPanels';

/** Gentle prompts for looking back. One is shown per week, never a score. */
export const RECAP_PROMPTS = [
    'What helped you rest last week?',
    'Which moment from last week would you like more of?',
    'What felt a little lighter than you expected?',
    'Who or what made last week easier?',
    'What would you like to carry into this week?',
];

export type RecapWeek = {
    weekStart: string;
    weekEnd: string;
    /** The week's saved check-ins, oldest first. */
    entries: Reflection[];
    prompt: string;
};

/**
 * Returns last week when it has ended and holds at least one saved,
 * non-sample check-in. Older weeks never come back as notices.
 */
export function lastWeekRecap(
    items: Reflection[],
    localToday: string,
    weekStartsOn: number,
): RecapWeek | null {
    const current = weekRange(localToday, weekStartsOn);
    const last = weekRange(addDays(current.weekStart, -1), weekStartsOn);
    const entries = items
        .filter(
            (item) =>
                !item.sample &&
                item.entryDate >= last.weekStart &&
                item.entryDate <= last.weekEnd,
        )
        .sort((a, b) => a.entryDate.localeCompare(b.entryDate));
    if (!entries.length) return null;
    const seed =
        Number(last.weekStart.replaceAll('-', '')) % RECAP_PROMPTS.length;
    return { ...last, entries, prompt: RECAP_PROMPTS[seed]! };
}

export type RecapShift = {
    label: string;
    fromT: number;
    toT: number;
    since: string;
};

/**
 * Shifts for the week's newest check-in that pass the usual threshold,
 * compared with a saved check-in at least 7 days earlier. Check-ins in the
 * same week overlap their recall windows, so they are never compared, and
 * sample entries are not the person's own, so they are skipped.
 */
export function recapShifts(
    week: RecapWeek,
    items: Reflection[],
): RecapShift[] {
    const newest = week.entries.at(-1)!;
    const older = items
        .filter((item) => !item.sample && item.entryDate < newest.entryDate)
        .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
    const other = defaultCompareEntry(newest, older);
    if (!other) return [];
    const shift = compareTScoreShifts(newest, other);
    if (shift?.kind !== 'ready') return [];
    return shift.rows
        .filter((row) => row.likelyRealShift)
        .map((row) => ({
            label: row.label,
            fromT: row.fromT,
            toT: row.toT,
            since: other.entryDate,
        }));
}
