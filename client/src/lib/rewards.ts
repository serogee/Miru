import type { BadgesResponse, Wallet } from '../../../shared/contracts';
import {
    BADGE_ENTRY_BY_ID,
    type BadgeEntry,
    type BadgeId,
} from '../../../shared/badges';

/** The Dew award keys and badge ids an account held at one moment. */
export type RewardSnapshot = {
    dewKeys: string[];
    badgeIds: string[];
};

export type RewardLine = { amount: number; label: string };

export type Reward = {
    dew: RewardLine[];
    badges: BadgeEntry[];
};

export function snapshotOf(
    wallet: Wallet,
    badges: BadgesResponse,
): RewardSnapshot {
    return {
        dewKeys: wallet.entries.map((entry) => entry.eventKey),
        badgeIds: badges.earned.map((badge) => badge.id),
    };
}

function dewLabel(eventKey: string): string | null {
    const kind = eventKey.split(':')[0];
    if (kind === 'checkin') return 'for checking in';
    if (kind === 'welcome') return 'welcome gift';
    if (kind === 'starter') return 'starter gift';
    if (kind === 'recap') return 'for looking back on your week';
    return null;
}

/**
 * Returns what a save earned: Dew awards and badges held now that were not
 * in `before`. Spending and unknown awards are left out. Returns null
 * when nothing new was earned, so a same-day retake shows no notice.
 */
export function rewardBetween(
    before: RewardSnapshot,
    wallet: Wallet,
    badges: BadgesResponse,
): Reward | null {
    const heldKeys = new Set(before.dewKeys);
    const dew = wallet.entries
        .filter((entry) => !heldKeys.has(entry.eventKey) && entry.amount > 0)
        .flatMap((entry) => {
            const label = dewLabel(entry.eventKey);
            return label ? [{ amount: entry.amount, label }] : [];
        })
        // Check-in first, then gifts.
        .sort(
            (a, b) =>
                Number(b.label === 'for checking in') -
                Number(a.label === 'for checking in'),
        );
    const heldBadges = new Set(before.badgeIds);
    const earned = badges.earned
        .filter((badge) => !heldBadges.has(badge.id))
        .map((badge) => BADGE_ENTRY_BY_ID[badge.id as BadgeId])
        .filter(Boolean);
    return dew.length || earned.length ? { dew, badges: earned } : null;
}
