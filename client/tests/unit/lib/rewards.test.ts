import { describe, expect, it } from 'vitest';
import type { BadgesResponse, Wallet } from '../../../../shared/contracts';
import { rewardBetween, snapshotOf } from '../../../src/lib/rewards';

const at = '2026-12-20T08:00:00.000Z';
const wallet = (...keys: [string, number][]): Wallet => ({
    balance: keys.reduce((sum, [, amount]) => sum + amount, 0),
    entries: keys.map(([eventKey, amount]) => ({
        eventKey,
        amount,
        createdAt: at,
    })),
    owned: [],
    defaultOutfit: null,
});
const badges = (...ids: string[]): BadgesResponse => ({
    earned: ids.map((id) => ({ id, earnedOn: '2026-12-20', awardedAt: at })),
});

describe('rewardBetween', () => {
    it('shows only the Dew and badges the save added, check-in first', () => {
        const before = snapshotOf(wallet(['starter', 50]), badges());
        const reward = rewardBetween(
            before,
            wallet(
                ['starter', 50],
                ['welcome:2026-12-20', 20],
                ['checkin:2026-12-20', 15],
            ),
            badges('first-checkin', 'welcome-back'),
        );
        expect(reward?.dew).toEqual([
            { amount: 15, label: 'for checking in' },
            { amount: 20, label: 'welcome gift' },
        ]);
        expect(reward?.badges.map((badge) => badge.name)).toEqual([
            'First check-in',
            'Welcome back',
        ]);
    });

    it('returns null for a same-day retake and ignores spending', () => {
        const held = wallet(['starter', 50], ['checkin:2026-12-20', 15]);
        const before = snapshotOf(held, badges('first-checkin'));
        expect(rewardBetween(before, held, badges('first-checkin'))).toBe(null);
        expect(
            rewardBetween(
                before,
                wallet(
                    ['starter', 50],
                    ['checkin:2026-12-20', 15],
                    ['unlock:flower-crown', -35],
                ),
                badges('first-checkin', 'not-a-badge'),
            ),
        ).toBe(null);
    });
});
