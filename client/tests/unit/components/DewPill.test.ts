// @vitest-environment jsdom
import { createElement } from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const wallet = {
    balance: 65,
    entries: [],
    owned: ['acorn-cap', 'campfire-scarf'],
    defaultOutfit: null,
};

async function renderPill(services: object) {
    vi.doMock('../../../src/app/Services', () => ({
        useServices: () => services,
        useOptionalServices: () => services,
    }));
    const dew = await import('../../../src/lib/dew');
    dew.resetDewBalance();
    const { DewPill } = await import('../../../src/components/ui/DewPill');
    return {
        ...render(createElement(MemoryRouter, null, createElement(DewPill))),
        dew,
    };
}

describe('DewPill', () => {
    beforeEach(() => vi.resetModules());

    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('shows the balance for a signed-in account and updates live from the Dew store', async () => {
        const getWallet = vi.fn(async () => wallet);
        const { dew } = await renderPill({
            api: { getWallet },
            signedIn: true,
        });
        await waitFor(() =>
            expect(
                screen.getByTitle(/Dew comes from daily check-ins/).textContent,
            ).toBe('65 Dew'),
        );
        expect(getWallet).toHaveBeenCalledTimes(1);

        act(() => {
            dew.publishDewBalance(90);
        });
        expect(
            screen.getByTitle(/Dew comes from daily check-ins/).textContent,
        ).toBe('90 Dew');
        expect(getWallet).toHaveBeenCalledTimes(1);

        getWallet.mockResolvedValueOnce({ ...wallet, balance: 115 });
        act(() => {
            dew.invalidateDewBalance();
        });
        await waitFor(() =>
            expect(
                screen.getByTitle(/Dew comes from daily check-ins/).textContent,
            ).toBe('115 Dew'),
        );
        expect(getWallet).toHaveBeenCalledTimes(2);
    });

    it('stays hidden while signed out or when the wallet fails', async () => {
        const getWallet = vi.fn(async () => wallet);
        const signedOut = await renderPill({
            api: { getWallet },
            signedIn: false,
        });
        expect(signedOut.container.querySelector('[data-dew-pill]')).toBe(null);
        expect(getWallet).not.toHaveBeenCalled();
        cleanup();
        vi.resetModules();

        const failing = vi.fn(async () => {
            throw new Error('offline');
        });
        const failed = await renderPill({
            api: { getWallet: failing },
            signedIn: true,
        });
        await waitFor(() => expect(failing).toHaveBeenCalled());
        expect(failed.container.querySelector('[data-dew-pill]')).toBe(null);
    });
});
