/**
 * Check-in badges. Badges count showing up, never scores, forms or streaks:
 * counts are lifetime totals of distinct check-in days, skipping days never
 * loses anything, and badges never award Dew.
 */
import { daysBetween } from './dates';
import { WELCOME_GAP_DAYS } from './rewards';

export type BadgeId =
    | 'first-checkin'
    | 'checkins-3'
    | 'checkins-7'
    | 'checkins-14'
    | 'checkins-30'
    | 'checkins-60'
    | 'checkins-100'
    | 'checkins-365'
    | 'first-note'
    | 'welcome-back';

export interface BadgeEntry {
    id: BadgeId;
    name: string;
    /** What the badge remembers, shown once it is earned. */
    description: string;
    /** How to earn it, shown on the soft outline before it is earned. */
    howToEarn: string;
}

export const BADGE_CATALOGUE: BadgeEntry[] = [
    {
        id: 'first-checkin',
        name: 'First check-in',
        description:
            'Stopped by your clearing and planted your first quiet moment.',
        howToEarn: 'Save your first check-in.',
    },
    {
        id: 'checkins-3',
        name: '3 check-ins',
        description: 'Checked in three times. A little sprout is waking up.',
        howToEarn: 'Check in on 3 days, whichever days suit you.',
    },
    {
        id: 'checkins-7',
        name: '7 check-ins',
        description: 'Checked in seven times, at whatever pace felt right.',
        howToEarn: 'Check in on 7 days, whichever days suit you.',
    },
    {
        id: 'checkins-14',
        name: '14 check-ins',
        description: 'Checked in fourteen times. A young sapling is rooting.',
        howToEarn: 'Check in on 14 days, whichever days suit you.',
    },
    {
        id: 'checkins-30',
        name: '30 check-ins',
        description: 'Checked in thirty times, growing steady shade.',
        howToEarn: 'Check in on 30 days, whichever days suit you.',
    },
    {
        id: 'checkins-60',
        name: '60 check-ins',
        description: 'Checked in sixty times. Quiet visits are blooming.',
        howToEarn: 'Check in on 60 days, whichever days suit you.',
    },
    {
        id: 'checkins-100',
        name: '100 check-ins',
        description: 'Checked in a hundred times, building a sunlit clearing.',
        howToEarn: 'Check in on 100 days, whichever days suit you.',
    },
    {
        id: 'checkins-365',
        name: '365 check-ins',
        description: 'Checked in 365 times. A whole grove grows by the pond.',
        howToEarn: 'Check in on 365 days, whichever days suit you.',
    },
    {
        id: 'first-note',
        name: 'First note',
        description: 'Jotted down a gentle note about how the day felt.',
        howToEarn: 'Add a note to a check-in.',
    },
    {
        id: 'welcome-back',
        name: 'Welcome back',
        description: 'Came back to your clearing after some time away.',
        howToEarn: `Check in again after more than ${WELCOME_GAP_DAYS} days away.`,
    },
];

export const BADGE_ENTRY_BY_ID = Object.fromEntries(
    BADGE_CATALOGUE.map((badge) => [badge.id, badge]),
) as Record<BadgeId, BadgeEntry>;

const COUNT_BADGES: [number, BadgeId][] = [
    [1, 'first-checkin'],
    [3, 'checkins-3'],
    [7, 'checkins-7'],
    [14, 'checkins-14'],
    [30, 'checkins-30'],
    [60, 'checkins-60'],
    [100, 'checkins-100'],
    [365, 'checkins-365'],
];

/** One saved check-in, as the badge rules see it. */
export interface BadgeDay {
    entryDate: string;
    hasNote: boolean;
}

export interface EarnedBadge {
    badgeId: BadgeId;
    /** The entry day that first met the rule. */
    earnedOn: string;
}

/**
 * Returns every badge the saved check-ins qualify for. Several check-ins on
 * one day count once, so a retake never adds a count badge.
 */
export function badgesFor(days: BadgeDay[]): EarnedBadge[] {
    const noteByDate = new Map<string, boolean>();
    for (const day of days)
        noteByDate.set(
            day.entryDate,
            (noteByDate.get(day.entryDate) ?? false) || day.hasNote,
        );
    const dates = [...noteByDate.keys()].sort();
    const earned: EarnedBadge[] = [];
    for (const [count, badgeId] of COUNT_BADGES)
        if (dates.length >= count)
            earned.push({ badgeId, earnedOn: dates[count - 1]! });
    const noted = dates.find((date) => noteByDate.get(date));
    if (noted) earned.push({ badgeId: 'first-note', earnedOn: noted });
    const back = dates.find(
        (date, index) =>
            index > 0 &&
            daysBetween(dates[index - 1]!, date) > WELCOME_GAP_DAYS,
    );
    if (back) earned.push({ badgeId: 'welcome-back', earnedOn: back });
    return earned;
}
