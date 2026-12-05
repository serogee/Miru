import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { RecapOpenResponse } from '../../../shared/contracts.ts';
import { daysBetween } from '../../../shared/dates.ts';
import { DEW } from '../../../shared/rewards.ts';
import { today, weekRange } from '../dates.ts';
import { ServiceError } from '../errors.ts';
import type { State } from '../store/types.ts';
import { resolveCallerTimeZone } from './checkins.ts';
import {
    actor,
    resolveLiveBearer,
    type LiveCaller,
    type ServerContext,
} from './context.ts';
import {
    demoWallet,
    ensureDemoStarter,
    grantDemoDew,
    readLiveWallet,
} from './wardrobe.ts';

/** The ledger key for opening a week's recap. */
export function recapEvent(weekStart: string) {
    return `recap:${weekStart}`;
}

/**
 * Returns true if any previously claimed recap week overlaps the 7-day range
 * starting on `weekStart` (preventing duplicate claims by changing weekStartsOn).
 */
export function hasOverlappingRecap(
    entries: { eventKey: string }[],
    weekStart: string,
): boolean {
    return entries.some((entry) => {
        if (!entry.eventKey.startsWith('recap:')) return false;
        const otherStart = entry.eventKey.slice(6);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(otherStart)) return false;
        return Math.abs(daysBetween(otherStart, weekStart)) < 7;
    });
}

/**
 * Checks that `weekStart` starts a week that has already ended for the
 * caller and that holds at least one saved check-in.
 */
export function checkRecapWeek(input: {
    weekStart: string;
    weekStartsOn: number;
    localToday: string;
    entryDates: string[];
}) {
    const week = weekRange(input.weekStart, input.weekStartsOn);
    if (week.weekStart !== input.weekStart)
        throw new ServiceError(
            'VALIDATION',
            'That day does not start one of your weeks.',
        );
    if (week.weekEnd >= input.localToday)
        throw new ServiceError(
            'CONFLICT',
            'This week is still going. Its recap opens once it ends.',
        );
    if (
        !input.entryDates.some(
            (day) => day >= week.weekStart && day <= week.weekEnd,
        )
    )
        throw new ServiceError(
            'NOT_FOUND',
            'That week has no check-ins to look back on.',
        );
}

function demoEntryDates(state: State, ownerId: string) {
    return Object.values(state.reflections)
        .filter((r) => r.ownerId === ownerId && !r.summary.sample)
        .map((r) => r.summary.entryDate);
}

async function openLiveRecap(
    ctx: ServerContext,
    request: FastifyRequest,
    caller: LiveCaller,
    weekStart: string,
): Promise<RecapOpenResponse> {
    const store = ctx.liveStore;
    if (!store.listBadgeDays || !store.grantDew)
        throw new ServiceError(
            'UNAVAILABLE',
            'Recaps are not available on this server yet.',
        );
    const [settings, timeZone, days, before] = await Promise.all([
        store.readSettings(caller.userId, caller.token),
        resolveCallerTimeZone(ctx, request, caller),
        store.listBadgeDays(caller.userId, caller.token),
        readLiveWallet(ctx, caller),
    ]);
    checkRecapWeek({
        weekStart,
        weekStartsOn: settings?.weekStartsOn ?? 1,
        localToday: today(ctx.now(), timeZone),
        entryDates: days.map((day) => day.entryDate),
    });
    if (hasOverlappingRecap(before.entries, weekStart)) {
        return { wallet: before, awarded: false };
    }
    await store.grantDew(caller.userId, [
        { eventKey: recapEvent(weekStart), amount: DEW.recap },
    ]);
    const after = await readLiveWallet(ctx, caller);
    return { wallet: after, awarded: true };
}

function weekParam(request: FastifyRequest) {
    return z
        .object({ weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })
        .parse(request.params).weekStart;
}

export function registerRecapRoutes(app: FastifyInstance, ctx: ServerContext) {
    /**
     * Opening a finished week's recap awards the recap Dew once per week. It
     * rewards looking back, never what the week's check-ins said.
     */
    app.post('/api/v1/recaps/:weekStart/open', async (request) => {
        const weekStart = weekParam(request);
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller)
            return openLiveRecap(ctx, request, liveCaller, weekStart);
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        const timeZone = await resolveCallerTimeZone(ctx, request, null);
        return ctx.store.update((state) => {
            const browser = actor(ctx, state, request, true);
            const account = state.owners[browser.ownerId]!;
            checkRecapWeek({
                weekStart,
                weekStartsOn: account.preferences.weekStartsOn,
                localToday: today(ctx.now(), timeZone ?? browser.timeZone),
                entryDates: demoEntryDates(state, browser.ownerId),
            });
            const nowIso = ctx.now().toISOString();
            ensureDemoStarter(state, browser.ownerId, nowIso);
            const before = demoWallet(state, browser.ownerId);
            if (hasOverlappingRecap(before.entries, weekStart)) {
                return { wallet: before, awarded: false };
            }
            grantDemoDew(
                state,
                browser.ownerId,
                [{ eventKey: recapEvent(weekStart), amount: DEW.recap }],
                nowIso,
            );
            return {
                wallet: demoWallet(state, browser.ownerId),
                awarded: true,
            };
        });
    });
}
