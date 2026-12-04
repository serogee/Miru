// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const listHistory = vi.fn();
const useOptionalAuth = vi.fn();
const readDemoHeaderAccount = vi.fn();

vi.mock('../../../src/hooks/useHomeParallax', () => ({
    useHomeParallax: () => {},
}));

vi.mock('../../../src/integrations/connectors/http', () => ({
    createHttpServices: () => ({
        listHistory,
    }),
}));

vi.mock('../../../src/lib/auth', () => ({
    useOptionalAuth: () => useOptionalAuth(),
    readDemoHeaderAccount: () => readDemoHeaderAccount(),
}));

describe('Hero', () => {
    beforeEach(() => {
        listHistory.mockReset();
        useOptionalAuth.mockReturnValue(null);
        readDemoHeaderAccount.mockReturnValue(null);
    });

    afterEach(() => {
        cleanup();
    });

    it('renders guest copy without fetching reflections when signed out', async () => {
        const { Hero } = await import('../../../src/components/home/Hero');
        render(createElement(MemoryRouter, null, createElement(Hero)));

        expect(
            screen.getByText(/Take a breath\. Reflect on your past 7 days\./i),
        ).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Look around' })).toBeTruthy();
        expect(
            screen.getByRole('link', { name: /Start my check-in/i }),
        ).toBeTruthy();
        expect(screen.getByText(/Hi, I’m Mimu\./i)).toBeTruthy();
        expect(listHistory).not.toHaveBeenCalled();
    });

    it('falls back to guest copy when signed in with no saved check-ins', async () => {
        useOptionalAuth.mockReturnValue({
            user: { id: 'u1', email: 'a@example.com' },
        });
        listHistory.mockResolvedValue({ items: [], nextCursor: null });

        const { Hero } = await import('../../../src/components/home/Hero');
        render(createElement(MemoryRouter, null, createElement(Hero)));

        await waitFor(() => {
            expect(listHistory).toHaveBeenCalledTimes(1);
        });
        expect(
            screen.getByText(/Take a breath\. Reflect on your past 7 days\./i),
        ).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Look around' })).toBeTruthy();
    });

    it('renders welcome-back copy, latest Mimu name and date, and clearing links when signed in with entries', async () => {
        const year = new Date().getUTCFullYear();
        readDemoHeaderAccount.mockReturnValue({ displayName: 'Reader' });
        listHistory.mockResolvedValue({
            items: [
                {
                    id: 'r1',
                    entryDate: `${year}-06-15`,
                    result: { name: 'Sunny Mimu' },
                },
            ],
            nextCursor: null,
        });

        const { Hero } = await import('../../../src/components/home/Hero');
        render(createElement(MemoryRouter, null, createElement(Hero)));

        await waitFor(() => {
            expect(
                screen.getByText(
                    /Welcome back\. Your last check-in was Jun 15, when you met Sunny Mimu\./i,
                ),
            ).toBeTruthy();
        });
        expect(
            screen
                .getByRole('link', { name: 'Open my clearing' })
                .getAttribute('href'),
        ).toBe('/dashboard');
        expect(
            screen
                .getByRole('link', { name: /Check in today/i })
                .getAttribute('href'),
        ).toBe('/checkin-test');
        expect(screen.getByText(/Oh, hi again!/i)).toBeTruthy();
        expect(
            screen.getByText(/I saved you a spot by the fire\./i),
        ).toBeTruthy();
    });
});
