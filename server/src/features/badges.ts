import type { FastifyInstance } from 'fastify';
import {
    BadgesResponseSchema,
    type BadgesResponse,
    type EarnedBadgeRecord,
} from '../../../shared/contracts.ts';
import { badgesFor, type BadgeDay } from '../../../shared/badges.ts';
import { ServiceError } from '../errors.ts';
import type { State } from '../store/types.ts';
import {
    actor,
    resolveLiveBearer,
    type LiveCaller,
    type ServerContext,
} from './context.ts';

function toResponse(earned: EarnedBadgeRecord[]): BadgesResponse {
    return BadgesResponseSchema.parse({
        earned: [...earned].sort(
            (a, b) =>
                a.earnedOn.localeCompare(b.earnedOn) ||
                a.id.localeCompare(b.id),
        ),
    });
}

function demoBadgeDays(state: State, ownerId: string): BadgeDay[] {
    return Object.values(state.reflections)
        .filter((r) => r.ownerId === ownerId && !r.summary.sample)
        .map((r) => ({
            entryDate: r.summary.entryDate,
            hasNote: r.note.trim() !== '',
        }));
}

/**
 * Stores every badge the owner's saved demo check-ins qualify for. Badges
 * already held keep their dates, so deleting a check-in never takes one back.
 */
export function awardDemoBadges(state: State, ownerId: string, nowIso: string) {
    const held = (state.badges[ownerId] ||= {});
    for (const badge of badgesFor(demoBadgeDays(state, ownerId)))
        held[badge.badgeId] ??= { earnedOn: badge.earnedOn, awardedAt: nowIso };
}

function demoBadges(state: State, ownerId: string): BadgesResponse {
    return toResponse(
        Object.entries(state.badges[ownerId] ?? {}).map(([id, badge]) => ({
            id,
            ...badge,
        })),
    );
}

async function grantLive(ctx: ServerContext, caller: LiveCaller) {
    const store = ctx.liveStore;
    if (!store.listBadgeDays || !store.grantBadges) return;
    const days = await store.listBadgeDays(caller.userId, caller.token);
    await store.grantBadges(caller.userId, badgesFor(days));
}

/**
 * Stores the badges a newly saved live check-in earns. A failed award never
 * fails the save, and the next badge read fills it in.
 */
export async function awardLiveBadges(ctx: ServerContext, caller: LiveCaller) {
    try {
        await grantLive(ctx, caller);
    } catch (reason) {
        console.warn('Miru badges: the award could not be saved.', reason);
    }
}

async function readLiveBadges(
    ctx: ServerContext,
    caller: LiveCaller,
): Promise<BadgesResponse> {
    const store = ctx.liveStore;
    if (!store.readBadges)
        throw new ServiceError(
            'UNAVAILABLE',
            'Badges are not available on this server yet.',
        );
    // Fills in badges from check-ins saved before badges existed.
    await grantLive(ctx, caller);
    return toResponse(await store.readBadges(caller.userId, caller.token));
}

export function registerBadgeRoutes(app: FastifyInstance, ctx: ServerContext) {
    app.get('/api/v1/badges', async (request) => {
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) return readLiveBadges(ctx, liveCaller);
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        return ctx.store.update((state) => {
            const browser = actor(ctx, state, request, true);
            awardDemoBadges(state, browser.ownerId, ctx.now().toISOString());
            return demoBadges(state, browser.ownerId);
        });
    });
}
