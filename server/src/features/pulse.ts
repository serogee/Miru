import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Reflection } from '../../../shared/contracts.ts';
import { addDays } from '../../../shared/dates.ts';
import {
    PulseDimensionIdSchema,
    PulseDriftResponseSchema,
    PulseDriftScopeSchema,
    PulseDriftWindowSchema,
    PulseLeanFiltersSchema,
    PulseOverviewResponseSchema,
    PulseReleaseKindSchema,
    PulseResponseSchema,
    PulseWaveWindowSchema,
    type PulseDimensionId,
    type PulseReleaseKind,
} from '../../../shared/pulse.ts';
import {
    buildFallbackPulseOverview,
    buildPulseOverviewPayload,
    buildPulseOverviewPrompt,
    PULSE_OVERVIEW_RESPONSE_SCHEMA,
    validatePulseOverview,
    type PulseOverviewNarrative,
} from '../ai.ts';
import { today } from '../dates.ts';
import { ServiceError } from '../errors.ts';
import {
    buildDriftFlow,
    buildPulseResponse,
    computeSummaryAndOverviewInput,
    releaseKindFor,
    resolvePulseDemoMode,
    resolvePulseMinUsers,
    rowFromReflection,
    type PulseOverviewInput,
} from '../pulse.ts';
import { generateDemoPulseRows } from '../pulse-demo.ts';
import type { PulseSourceRow } from '../store/types.ts';
import {
    actor,
    resolveLiveBearer,
    type LiveCaller,
    type ServerContext,
} from './context.ts';

type CachedSource = {
    rows: PulseSourceRow[];
    demoData: boolean;
    fetchedAt: number;
    todayDate: string;
};

const DEFAULT_PULSE_CACHE_MS = 5 * 60 * 1000;
const DEFAULT_PULSE_OVERVIEW_CACHE_MS = 6 * 60 * 60 * 1000;

type CachedOverview = {
    source: 'ai' | 'fallback';
    narrative: PulseOverviewNarrative;
    generatedAt: number;
};

export type PulseSourceResolution = {
    rows: PulseSourceRow[];
    demoData: boolean;
    todayDate: string;
    minUsers: number;
    updatedAt: string;
};

async function readDemoStorePulseRows(
    ctx: ServerContext,
): Promise<PulseSourceRow[]> {
    const state = ctx.store.snapshot();
    const out: PulseSourceRow[] = [];
    for (const stored of Object.values(state.reflections)) {
        if (stored.summary.sample) continue;
        const account = state.owners[stored.ownerId];
        if (account && account.preferences.shareAnonymousPulse === false)
            continue;
        out.push(rowFromReflection(stored.ownerId, stored.summary));
    }
    return out;
}

async function resolveCallerReflections(
    ctx: ServerContext,
    request: FastifyRequest,
    liveCaller: LiveCaller | null,
    latestOnly = false,
): Promise<{ signedIn: boolean; userId: string | null; items: Reflection[] }> {
    if (liveCaller) {
        if (latestOnly) {
            const page = await ctx.liveStore.listReflections(
                liveCaller.userId,
                liveCaller.token,
                { limit: 1 },
            );
            return {
                signedIn: true,
                userId: liveCaller.userId,
                items: page.items,
            };
        }
        if (ctx.liveStore.listAllStoredReflections) {
            const stored = await ctx.liveStore.listAllStoredReflections(
                liveCaller.userId,
                liveCaller.token,
            );
            const items = stored
                .map((s) => s.summary)
                .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
            return { signedIn: true, userId: liveCaller.userId, items };
        }
        const page = await ctx.liveStore.listReflections(
            liveCaller.userId,
            liveCaller.token,
            { limit: 120 },
        );
        return {
            signedIn: true,
            userId: liveCaller.userId,
            items: page.items,
        };
    }
    if (ctx.mode === 'live') {
        return { signedIn: false, userId: null, items: [] };
    }
    const state = ctx.store.snapshot();
    if (!ctx.requestBrowser.has(request)) {
        return { signedIn: false, userId: null, items: [] };
    }
    const browser = actor(ctx, state, request);
    if (!browser.signedIn) {
        return { signedIn: false, userId: null, items: [] };
    }
    const items = Object.values(state.reflections)
        .filter((r) => r.ownerId === browser.ownerId)
        .map((r) => r.summary)
        .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
    return { signedIn: true, userId: browser.ownerId, items };
}

function parseDims(raw: string | undefined): PulseDimensionId[] {
    if (!raw?.trim()) return ['rest', 'pressure'];
    const parts = raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    const parsed: PulseDimensionId[] = [];
    for (const part of parts) {
        const res = PulseDimensionIdSchema.safeParse(part);
        if (!res.success) {
            throw new ServiceError(
                'VALIDATION',
                `Unknown pulse dimension "${part}".`,
            );
        }
        if (!parsed.includes(res.data)) parsed.push(res.data);
    }
    return parsed.length > 0 ? parsed : ['rest', 'pressure'];
}

function parseLean<T extends string>(
    raw: string | undefined,
    allowed: readonly [T, T],
): T | null {
    if (!raw || raw === 'any') return null;
    if (raw === allowed[0]) return allowed[0];
    if (raw === allowed[1]) return allowed[1];
    throw new ServiceError('VALIDATION', `Invalid lean filter value "${raw}".`);
}

export function createPulseSourceLoader(ctx: ServerContext) {
    let cache: CachedSource | null = null;
    let inFlight: Promise<CachedSource> | null = null;

    return async function loadSource(): Promise<PulseSourceResolution> {
        const nowDate = ctx.now();
        const nowMs = nowDate.getTime();
        const todayDate = today(nowDate, 'UTC');
        const minUsers = ctx.pulse?.minUsers ?? resolvePulseMinUsers();
        const ttlMs = ctx.pulse?.cacheTtlMs ?? DEFAULT_PULSE_CACHE_MS;
        const demoMode = ctx.pulse?.demoMode ?? resolvePulseDemoMode(ctx.mode);

        if (
            cache &&
            cache.todayDate === todayDate &&
            nowMs - cache.fetchedAt < ttlMs
        ) {
            return {
                rows: cache.rows,
                demoData: cache.demoData,
                todayDate,
                minUsers,
                updatedAt: new Date(cache.fetchedAt).toISOString(),
            };
        }

        if (!inFlight) {
            inFlight = (async (): Promise<CachedSource> => {
                if (demoMode === 'true') {
                    return {
                        rows: generateDemoPulseRows(todayDate),
                        demoData: true,
                        fetchedAt: nowMs,
                        todayDate,
                    };
                }
                const sinceDate = addDays(todayDate, -120);
                const realRows =
                    ctx.mode === 'live'
                        ? await (ctx.liveStore.readPulseSourceRows?.(
                              sinceDate,
                          ) ?? Promise.resolve([]))
                        : await readDemoStorePulseRows(ctx);

                const distinctRealUsers = new Set(realRows.map((r) => r.userId))
                    .size;
                if (demoMode === 'auto' && distinctRealUsers < minUsers) {
                    return {
                        rows: generateDemoPulseRows(todayDate),
                        demoData: true,
                        fetchedAt: nowMs,
                        todayDate,
                    };
                }
                return {
                    rows: realRows,
                    demoData: false,
                    fetchedAt: nowMs,
                    todayDate,
                };
            })().finally(() => {
                inFlight = null;
            });
        }

        const resolved = await inFlight;
        cache = resolved;
        return {
            rows: resolved.rows,
            demoData: resolved.demoData,
            todayDate,
            minUsers,
            updatedAt: new Date(resolved.fetchedAt).toISOString(),
        };
    };
}

export async function loadPulseOverviewContext(
    loadSource: () => Promise<PulseSourceResolution>,
    ctx: ServerContext,
    request: FastifyRequest,
    preferredWindow: '7d' | '30d' | '90d',
): Promise<{
    source: PulseSourceResolution;
    overviewInput: PulseOverviewInput | null;
    personalTieIn: string | null;
    windowLabel: '7d' | '30d' | '90d';
    distinctUsers: number;
    entries: number;
}> {
    const [source, liveCaller] = await Promise.all([
        loadSource(),
        resolveLiveBearer(ctx, request),
    ]);
    const caller = await resolveCallerReflections(
        ctx,
        request,
        liveCaller,
        true,
    );
    const userLatest = caller.items[0] ?? null;
    const { summary, overviewInput } = computeSummaryAndOverviewInput(
        source.rows,
        userLatest,
        {
            todayDate: source.todayDate,
            preferredWindow,
            minUsers: source.minUsers,
        },
    );
    return {
        source,
        overviewInput,
        personalTieIn: summary.personalTieIn,
        windowLabel: summary.windowLabel,
        distinctUsers: summary.distinctUsers,
        entries: summary.entries,
    };
}

export function registerPulseRoutes(app: FastifyInstance, ctx: ServerContext) {
    const loadSource = createPulseSourceLoader(ctx);
    const overviewCache = new Map<string, CachedOverview>();
    const overviewInFlight = new Map<string, Promise<CachedOverview>>();

    const enforcePulseRateLimit = (request: FastifyRequest) => {
        if (!ctx.rateLimiters.allowPulseIp(request.ip || 'unknown')) {
            throw new ServiceError(
                'RATE_LIMITED',
                'Too many Clearing Pulse requests. Please wait a moment.',
            );
        }
    };

    app.get('/api/v1/pulse', async (request) => {
        enforcePulseRateLimit(request);
        const query = z
            .object({
                window: PulseWaveWindowSchema.optional(),
                release: PulseReleaseKindSchema.optional(),
            })
            .strict()
            .parse(request.query ?? {});

        const [source, liveCaller] = await Promise.all([
            loadSource(),
            resolveLiveBearer(ctx, request),
        ]);
        const caller = await resolveCallerReflections(
            ctx,
            request,
            liveCaller,
            true,
        );
        const userLatest = caller.items[0] ?? null;

        const inferredRelease: PulseReleaseKind =
            query.release ??
            (userLatest ? releaseKindFor(userLatest.result.releaseId) : null) ??
            'adult';

        return PulseResponseSchema.parse(
            buildPulseResponse(source.rows, userLatest, {
                todayDate: source.todayDate,
                updatedAt: source.updatedAt,
                window: query.window ?? '30d',
                releaseKind: inferredRelease,
                minUsers: source.minUsers,
                demoData: source.demoData,
            }),
        );
    });

    app.get('/api/v1/pulse/drift', async (request) => {
        enforcePulseRateLimit(request);
        const raw = z
            .object({
                scope: PulseDriftScopeSchema.optional(),
                window: PulseDriftWindowSchema.optional(),
                dims: z.string().max(64).optional(),
                rest: z.string().max(8).optional(),
                feelings: z.string().max(8).optional(),
                pressure: z.string().max(8).optional(),
                energy: z.string().max(8).optional(),
            })
            .strict()
            .parse(request.query ?? {});

        const scope = raw.scope ?? 'clearing';
        const dims = parseDims(raw.dims);
        const leans = PulseLeanFiltersSchema.parse({
            rest: parseLean(raw.rest, ['R', 'S']),
            feelings: parseLean(raw.feelings, ['P', 'L']),
            pressure: parseLean(raw.pressure, ['C', 'T']),
            energy: parseLean(raw.energy, ['E', 'D']),
        });
        const requestedWindow =
            raw.window ?? (scope === 'user' ? 'all' : 'week');

        if (scope === 'user') {
            const liveCaller = await resolveLiveBearer(ctx, request);
            const caller = await resolveCallerReflections(
                ctx,
                request,
                liveCaller,
            );
            const todayDate = today(ctx.now(), 'UTC');
            if (!caller.signedIn || !caller.userId) {
                return PulseDriftResponseSchema.parse({
                    status: 'unauthenticated',
                    demoData: false,
                    scope: 'user',
                    requestedWindow,
                    resolvedWindow: requestedWindow,
                    leftAxisLabel:
                        requestedWindow === 'week'
                            ? '~7 days ago'
                            : '7 days earlier',
                    rightAxisLabel:
                        requestedWindow === 'week' ? 'Today' : '7 days later',
                    dims,
                    leans,
                    minUsers: 1,
                    distinctUsers: 0,
                    totalPairs: 0,
                    foldedSmallBuckets: false,
                    leftNodes: [],
                    rightNodes: [],
                    ribbons: [],
                    latestPair: null,
                });
            }
            const userRows = caller.items.map((item) =>
                rowFromReflection(caller.userId!, item),
            );
            return PulseDriftResponseSchema.parse(
                buildDriftFlow(userRows, {
                    todayDate,
                    scope: 'user',
                    window: requestedWindow,
                    dims,
                    leans,
                    minUsers: 1,
                    demoData: false,
                }),
            );
        }

        const source = await loadSource();
        return PulseDriftResponseSchema.parse(
            buildDriftFlow(source.rows, {
                todayDate: source.todayDate,
                scope: 'clearing',
                window: requestedWindow,
                dims,
                leans,
                minUsers: source.minUsers,
                demoData: source.demoData,
            }),
        );
    });

    app.get('/api/v1/pulse/overview', async (request) => {
        enforcePulseRateLimit(request);
        const query = z
            .object({
                window: z.enum(['7d', '30d']).optional(),
            })
            .strict()
            .parse(request.query ?? {});

        const preferredWindow = query.window ?? '7d';
        const context = await loadPulseOverviewContext(
            loadSource,
            ctx,
            request,
            preferredWindow,
        );

        if (!context.overviewInput) {
            return PulseOverviewResponseSchema.parse({
                status: 'insufficient',
                source: null,
                demoData: context.source.demoData,
                windowLabel: context.windowLabel,
                updatedAt: context.source.updatedAt,
                distinctUsers: context.distinctUsers,
                entries: context.entries,
                headline: null,
                summary: null,
                highlights: [],
                gentleLine: null,
                personalTieIn: null,
            });
        }

        const nowMs = ctx.now().getTime();
        const overviewTtlMs =
            ctx.pulse?.overviewCacheTtlMs ?? DEFAULT_PULSE_OVERVIEW_CACHE_MS;
        const cacheKey = `${context.windowLabel}:${context.source.todayDate}:${context.source.demoData ? 'demo' : 'live'}`;

        let entry = overviewCache.get(cacheKey);
        if (!entry || nowMs - entry.generatedAt >= overviewTtlMs) {
            let pending = overviewInFlight.get(cacheKey);
            if (!pending) {
                const safePayload = buildPulseOverviewPayload(
                    context.overviewInput,
                );
                const fallback = buildFallbackPulseOverview(safePayload);
                pending = (async (): Promise<CachedOverview> => {
                    if (!ctx.aiProvider) {
                        return {
                            source: 'fallback',
                            narrative: fallback,
                            generatedAt: nowMs,
                        };
                    }
                    try {
                        const prompt = buildPulseOverviewPrompt(safePayload);
                        const raw = await ctx.aiProvider({
                            system: prompt.system,
                            user: prompt.user,
                            maxTokens: 420,
                            responseMimeType: 'application/json',
                            responseSchema: PULSE_OVERVIEW_RESPONSE_SCHEMA,
                            minorLikely: true,
                        });
                        const validated = validatePulseOverview(raw, fallback);
                        return {
                            source:
                                validated.status === 'ok' ? 'ai' : 'fallback',
                            narrative: {
                                headline: validated.headline,
                                summary: validated.summary,
                                highlights: validated.highlights,
                                gentleLine: validated.gentleLine,
                            },
                            generatedAt: nowMs,
                        };
                    } catch {
                        return {
                            source: 'fallback',
                            narrative: fallback,
                            generatedAt: nowMs,
                        };
                    }
                })().finally(() => {
                    overviewInFlight.delete(cacheKey);
                });
                overviewInFlight.set(cacheKey, pending);
            }
            entry = await pending;
            overviewCache.set(cacheKey, entry);
            if (overviewCache.size > 16) {
                for (const [key, value] of overviewCache) {
                    if (nowMs - value.generatedAt >= overviewTtlMs) {
                        overviewCache.delete(key);
                    }
                }
            }
        }

        return PulseOverviewResponseSchema.parse({
            status: 'ready',
            source: entry.source,
            demoData: context.source.demoData,
            windowLabel: context.windowLabel,
            updatedAt: new Date(entry.generatedAt).toISOString(),
            distinctUsers: context.distinctUsers,
            entries: context.entries,
            headline: entry.narrative.headline,
            summary: entry.narrative.summary,
            highlights: entry.narrative.highlights,
            gentleLine: entry.narrative.gentleLine,
            personalTieIn: context.personalTieIn,
        });
    });

    return { loadSource };
}
