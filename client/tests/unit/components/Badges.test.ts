// @vitest-environment jsdom
import { createElement } from 'react';
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BADGE_ENTRY_BY_ID } from '../../../../shared/badges';
import { RewardNotice } from '../../../src/components/badges/RewardNotice';

describe('BadgeShelf', () => {
    beforeEach(() => vi.resetModules());

    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('shows earned badges with their day and the rest as how to earn them', async () => {
        const getBadges = vi.fn(async () => ({
            earned: [
                {
                    id: 'first-checkin',
                    earnedOn: '2026-12-20',
                    awardedAt: '2026-12-20T08:00:00.000Z',
                },
            ],
        }));
        vi.doMock('../../../src/app/Services', () => ({
            useServices: () => ({ api: { getBadges }, signedIn: true }),
        }));
        const { BadgeShelf } =
            await import('../../../src/components/badges/BadgeShelf');
        const { container } = render(createElement(BadgeShelf));
        await waitFor(() =>
            expect(container.querySelector('[data-badge-shelf]')).toBeTruthy(),
        );
        const first = container.querySelector('[data-badge="first-checkin"]')!;
        expect(first.getAttribute('data-earned')).toBe('true');
        expect(first.textContent).toContain('Earned Dec 20, 2026');
        const seven = container.querySelector('[data-badge="checkins-7"]')!;
        expect(seven.getAttribute('data-earned')).toBe('false');
        expect(seven.textContent).toContain('whichever days suit you');
        expect(container.querySelectorAll('[data-badge]')).toHaveLength(10);
    });
});

describe('RewardNotice', () => {
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    it('closes after 9 seconds and pauses while hovered', () => {
        vi.useFakeTimers();
        const onClose = vi.fn();
        render(
            createElement(RewardNotice, {
                reward: {
                    dew: [{ amount: 15, label: 'for checking in' }],
                    badges: [BADGE_ENTRY_BY_ID['first-checkin']],
                },
                onClose,
            }),
        );
        const notice = screen.getByRole('status');
        expect(notice.textContent).toContain('+15 Dew for checking in');
        expect(notice.textContent).toContain('New badge: First check-in');
        act(() => vi.advanceTimersByTime(4000));
        fireEvent.mouseEnter(notice);
        act(() => vi.advanceTimersByTime(20000));
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.mouseLeave(notice);
        act(() => vi.advanceTimersByTime(4900));
        expect(onClose).not.toHaveBeenCalled();
        act(() => vi.advanceTimersByTime(200));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
