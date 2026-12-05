import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
    OutfitSchema,
    WalletSchema,
    type DewEntry,
    type Outfit,
    type Wallet,
} from '../../../shared/contracts.ts';
import {
    COSMETIC_ENTRY_BY_ID,
    STARTER_ITEMS,
} from '../../../shared/cosmetics.ts';
import {
    DEW,
    STARTER_EVENT,
    balanceOf,
    checkinAwards,
    unlockEvent,
    type DewAward,
} from '../../../shared/rewards.ts';
import { today } from '../dates.ts';
import { ServiceError } from '../errors.ts';
import type { LiveStore, State } from '../store/types.ts';
import { resolveCallerTimeZone } from './checkins.ts';
import {
    actor,
    reflectionDto,
    resolveLiveBearer,
    type LiveCaller,
    type ServerContext,
} from './context.ts';

const STARTER_AWARD: DewAward = {
    eventKey: STARTER_EVENT,
    amount: DEW.starter,
};

function toWallet(
    entries: DewEntry[],
    owned: string[],
    defaultOutfit: Outfit | null,
): Wallet {
    return WalletSchema.parse({
        balance: balanceOf(entries),
        // Ledgers arrive oldest first, so reversing before the stable sort
        // keeps later rows first when two share a timestamp.
        entries: [...entries]
            .reverse()
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        owned: [...owned].sort(),
        defaultOutfit,
    });
}

/** Adds awards to an owner's demo ledger, skipping event keys it already has. */
export function grantDemoDew(
    state: State,
    ownerId: string,
    awards: DewAward[],
    nowIso: string,
    items: string[] = [],
) {
    const ledger = (state.dew[ownerId] ||= []);
    for (const award of awards)
        if (!ledger.some((entry) => entry.eventKey === award.eventKey))
            ledger.push({ ...award, createdAt: nowIso });
    const owned = (state.wardrobe[ownerId] ||= {});
    for (const item of items) owned[item] ??= nowIso;
}

/** Gives an owner the one-time starter gift: 50 Dew and the starter items. */
export function ensureDemoStarter(
    state: State,
    ownerId: string,
    nowIso: string,
) {
    grantDemoDew(state, ownerId, [STARTER_AWARD], nowIso, STARTER_ITEMS);
}

/**
 * Awards Dew for a newly saved demo entry. Samples earn nothing, and the
 * welcome gift compares against the latest earlier real entry.
 */
export function awardDemoCheckin(
    state: State,
    ownerId: string,
    entryDate: string,
    nowIso: string,
    allowWelcome = true,
) {
    const previous = allowWelcome
        ? Object.values(state.reflections)
              .filter(
                  (r) =>
                      r.ownerId === ownerId &&
                      !r.summary.sample &&
                      r.summary.entryDate < entryDate,
              )
              .map((r) => r.summary.entryDate)
              .sort()
              .at(-1)
        : undefined;
    ensureDemoStarter(state, ownerId, nowIso);
    grantDemoDew(
        state,
        ownerId,
        checkinAwards(entryDate, previous ?? null),
        nowIso,
    );
}

export function demoWallet(state: State, ownerId: string): Wallet {
    const account = state.owners[ownerId];
    return toWallet(
        state.dew[ownerId] ?? [],
        Object.keys(state.wardrobe[ownerId] ?? {}),
        account?.defaultOutfit ?? null,
    );
}

function liveWallet(
    ctx: ServerContext,
): Required<
    Pick<
        LiveStore,
        'readWallet' | 'grantDew' | 'unlockItem' | 'writeDefaultOutfit'
    >
> &
    Pick<LiveStore, 'grantStarter'> {
    const store = ctx.liveStore;
    if (
        !store.readWallet ||
        !store.grantDew ||
        !store.unlockItem ||
        !store.writeDefaultOutfit
    )
        throw new ServiceError(
            'UNAVAILABLE',
            'Dew is not available on this server yet.',
        );
    return {
        readWallet: store.readWallet.bind(store),
        grantDew: store.grantDew.bind(store),
        grantStarter: store.grantStarter?.bind(store),
        unlockItem: store.unlockItem.bind(store),
        writeDefaultOutfit: store.writeDefaultOutfit.bind(store),
    };
}

export async function readLiveWallet(
    ctx: ServerContext,
    caller: LiveCaller,
): Promise<Wallet> {
    const live = liveWallet(ctx);
    let wallet = await live.readWallet(caller.userId, caller.token);
    const missingStarter =
        !wallet.entries.some((entry) => entry.eventKey === STARTER_EVENT) ||
        !STARTER_ITEMS.every((item) => wallet.owned.includes(item));
    if (missingStarter) {
        if (live.grantStarter) {
            await live.grantStarter(caller.userId, STARTER_AWARD.amount, [
                ...STARTER_ITEMS,
            ]);
        } else {
            await live.grantDew(caller.userId, [STARTER_AWARD], STARTER_ITEMS);
        }
        wallet = await live.readWallet(caller.userId, caller.token);
    }
    return toWallet(wallet.entries, wallet.owned, wallet.defaultOutfit);
}

/**
 * Awards Dew for a newly saved live entry. A failed award never fails the
 * save: the check-in is already stored, and Dew is a small extra.
 */
export async function awardLiveCheckin(
    ctx: ServerContext,
    caller: LiveCaller,
    entryDate: string,
    allowWelcome = true,
) {
    const store = ctx.liveStore;
    if (!store.grantDew) return;
    try {
        let previous: string | undefined;
        if (allowWelcome) {
            const page = await store.listReflections(
                caller.userId,
                caller.token,
                {
                    limit: 20,
                },
            );
            previous = page.items
                .map((r) => r.entryDate)
                .filter((date) => date < entryDate)
                .sort()
                .at(-1);
        }
        await store.grantDew(
            caller.userId,
            [STARTER_AWARD, ...checkinAwards(entryDate, previous ?? null)],
            STARTER_ITEMS,
        );
    } catch (reason) {
        console.warn(
            'Miru Dew: the check-in award could not be saved.',
            reason,
        );
    }
}

function requireItem(itemId: string) {
    const item = COSMETIC_ENTRY_BY_ID[itemId];
    if (!item)
        throw new ServiceError(
            'NOT_FOUND',
            'That item is not in the Camp Pack.',
        );
    return item;
}

function normalizeOutfit(outfit: Outfit | null): Outfit | null {
    if (!outfit) return null;
    const entries = Object.entries(outfit).filter(([, id]) => Boolean(id));
    return entries.length ? (Object.fromEntries(entries) as Outfit) : null;
}

function checkOutfit(outfit: Outfit | null, owned: string[]) {
    if (!outfit) return;
    for (const [slot, itemId] of Object.entries(outfit)) {
        if (!itemId) continue;
        const item = requireItem(itemId);
        if (item.slot !== slot)
            throw new ServiceError(
                'VALIDATION',
                `${item.name} is worn in the ${item.slot} slot.`,
            );
        if (!owned.includes(itemId))
            throw new ServiceError(
                'CONFLICT',
                `Unlock ${item.name} before wearing it every day.`,
            );
    }
}

function notEnoughDew(price: number, balance: number) {
    return new ServiceError(
        'CONFLICT',
        `You need ${price - balance} more Dew for this item. Each daily check-in adds ${DEW.checkin}.`,
    );
}

export function registerWardrobeRoutes(
    app: FastifyInstance,
    ctx: ServerContext,
) {
    app.get('/api/v1/wallet', async (request) => {
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) return readLiveWallet(ctx, liveCaller);
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        return ctx.store.update((state) => {
            const browser = actor(ctx, state, request, true);
            ensureDemoStarter(state, browser.ownerId, ctx.now().toISOString());
            return demoWallet(state, browser.ownerId);
        });
    });

    app.post('/api/v1/wardrobe/unlock', async (request) => {
        const input = z
            .object({ itemId: z.string().min(1).max(40) })
            .strict()
            .parse(request.body);
        const item = requireItem(input.itemId);
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            const wallet = await readLiveWallet(ctx, liveCaller);
            if (wallet.owned.includes(item.id)) return wallet;
            if (wallet.balance < item.price)
                throw notEnoughDew(item.price, wallet.balance);
            await liveWallet(ctx).unlockItem(
                liveCaller.userId,
                item.id,
                item.price,
            );
            return readLiveWallet(ctx, liveCaller);
        }
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        return ctx.store.update((state) => {
            const browser = actor(ctx, state, request, true);
            const nowIso = ctx.now().toISOString();
            ensureDemoStarter(state, browser.ownerId, nowIso);
            const wallet = demoWallet(state, browser.ownerId);
            if (wallet.owned.includes(item.id)) return wallet;
            if (wallet.balance < item.price)
                throw notEnoughDew(item.price, wallet.balance);
            grantDemoDew(
                state,
                browser.ownerId,
                [{ eventKey: unlockEvent(item.id), amount: -item.price }],
                nowIso,
                [item.id],
            );
            return demoWallet(state, browser.ownerId);
        });
    });

    app.put('/api/v1/wardrobe/default', async (request) => {
        const input = z
            .object({ outfit: OutfitSchema.nullable() })
            .strict()
            .parse(request.body);
        const outfit = normalizeOutfit(input.outfit);
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            const wallet = await readLiveWallet(ctx, liveCaller);
            checkOutfit(outfit, wallet.owned);
            await liveWallet(ctx).writeDefaultOutfit(
                liveCaller.userId,
                liveCaller.token,
                outfit,
            );
            return readLiveWallet(ctx, liveCaller);
        }
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        return ctx.store.update((state) => {
            const browser = actor(ctx, state, request, true);
            ensureDemoStarter(state, browser.ownerId, ctx.now().toISOString());
            const wallet = demoWallet(state, browser.ownerId);
            checkOutfit(outfit, wallet.owned);
            state.owners[browser.ownerId]!.defaultOutfit = outfit;
            return demoWallet(state, browser.ownerId);
        });
    });

    app.put('/api/v1/wardrobe/today', async (request) => {
        const input = z
            .object({ outfit: OutfitSchema.nullable() })
            .strict()
            .parse(request.body);
        const outfit = normalizeOutfit(input.outfit);
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            const wallet = await readLiveWallet(ctx, liveCaller);
            checkOutfit(outfit, wallet.owned);
            if (!ctx.liveStore.writeTodayOutfit)
                throw new ServiceError(
                    'UNAVAILABLE',
                    "Today's outfit is not available on this server yet.",
                );
            const timeZone = await resolveCallerTimeZone(
                ctx,
                request,
                liveCaller,
            );
            const entryDate = today(ctx.now(), timeZone);
            // Cosmetic outfit changes intentionally leave revision unchanged.
            const updated = await ctx.liveStore.writeTodayOutfit(
                liveCaller.userId,
                entryDate,
                outfit,
            );
            if (!updated)
                throw new ServiceError(
                    'NOT_FOUND',
                    "Check in first to choose today's outfit.",
                );
            return reflectionDto(updated);
        }
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        const timeZone = await resolveCallerTimeZone(ctx, request, null);
        const entryDate = today(ctx.now(), timeZone);
        const updated = await ctx.store.update((state) => {
            const browser = actor(ctx, state, request, true);
            ensureDemoStarter(state, browser.ownerId, ctx.now().toISOString());
            const wallet = demoWallet(state, browser.ownerId);
            checkOutfit(outfit, wallet.owned);
            const target = Object.values(state.reflections).find(
                (record) =>
                    record.ownerId === browser.ownerId &&
                    !record.summary.sample &&
                    record.summary.entryDate === entryDate,
            );
            if (!target)
                throw new ServiceError(
                    'NOT_FOUND',
                    "Check in first to choose today's outfit.",
                );
            // Cosmetic outfit changes intentionally leave revision unchanged.
            target.summary.outfit = outfit;
            target.summary.updatedAt = ctx.now().toISOString();
            return target.summary;
        });
        return reflectionDto(updated);
    });
}
