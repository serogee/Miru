import Fastify, { type FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import type { ApiError } from '../../shared/contracts.ts';
import { createRateLimiter, type AIProvider } from './ai.ts';
import {
    createSupabaseTokenVerifier,
    extractBearerToken,
    type ResolvedCaller,
} from './auth/resolve.ts';
import {
    activeReleaseId,
    loadRelease,
    loadReleaseTarget,
    sharedRelease,
} from './config.ts';
import { createProviderFromEnv } from './connectors/registry.ts';
import { createStubProvider } from './connectors/stub.ts';
import { isValidTimeZone } from './dates.ts';
import { ServiceError } from './errors.ts';
import { registerAccountRoutes } from './features/account.ts';
import { registerAiRoutes } from './features/ai.ts';
import { registerCatalogRoutes } from './features/catalog.ts';
import { registerCheckinRoutes } from './features/checkins.ts';
import { newOwner, type ServerContext } from './features/context.ts';
import { registerHistoryRoutes } from './features/history.ts';
import { registerWardrobeRoutes } from './features/wardrobe.ts';
import { registerBadgeRoutes } from './features/badges.ts';
import { registerRecapRoutes } from './features/recaps.ts';
import { registerPulseRoutes } from './features/pulse.ts';
import { createClientStaticHandler } from './features/static.ts';
import type { Release, ReleaseTarget } from './model.ts';
import { loadSampleRecipes } from './samples.ts';
import { DemoStore } from './store/json.ts';
import { createSupabaseLiveStore } from './store/supabase.ts';
import type { DemoRepository, LiveStore } from './store/types.ts';

type AiOptions = {
    /** Injected provider for tests; otherwise built from env. */
    provider?: AIProvider;
    /** Injected token verifier returning the user id, or null. */
    verify?: (token: string) => Promise<string | null>;
    /** Optional override for live profile lookup in tests. */
    resolveMinorLikely?: (caller: ResolvedCaller) => Promise<boolean>;
    rateLimitNow?: () => number;
    suggestionRateLimit?: number;
    chatRateLimit?: number;
};

type Options = {
    root: string;
    mode?: 'demo' | 'live';
    dataFile?: string;
    repository?: DemoRepository;
    liveStore?: LiveStore;
    configuration?: {
        load(releaseId?: string): Promise<Release>;
        loadTarget?(): Promise<ReleaseTarget>;
    };
    now?: () => Date;
    trustProxy?: boolean;
    /** Optional built Vite client directory to serve alongside the API (single-service deploy). */
    clientDistDir?: string;
    scenario?: (request: FastifyRequest) =>
        | {
              delayMs?: number;
              error?: 'UNAVAILABLE' | 'RATE_LIMITED' | 'TIMEOUT';
          }
        | undefined;
    ai?: AiOptions;
    pulse?: {
        demoMode?: 'true' | 'false' | 'auto';
        minUsers?: number;
        cacheTtlMs?: number;
        overviewCacheTtlMs?: number;
        rateLimit?: number;
    };
};

const HTTP_STATUS: Record<ApiError['code'], number> = {
    VALIDATION: 400,
    UNAUTHENTICATED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    RATE_LIMITED: 429,
    UNAVAILABLE: 503,
    TIMEOUT: 503,
    OFFLINE: 503,
    ABORTED: 499,
    UNEXPECTED: 500,
};

function isPublicCatalogRoute(pathname: string) {
    return (
        pathname === '/api/v1/forms' ||
        pathname.startsWith('/api/v1/forms/') ||
        pathname === '/api/v1/references'
    );
}

export async function createApp(options: Options) {
    const root = resolve(options.root);
    const mode: 'demo' | 'live' =
        options.mode ??
        (process.env.MIRU_BACKEND_MODE === 'live' ? 'live' : 'demo');
    const now = options.now || (() => new Date());

    const hasInjectedProvider = Boolean(options.ai && 'provider' in options.ai);
    let aiProvider: AIProvider | undefined = hasInjectedProvider
        ? options.ai?.provider
        : createProviderFromEnv();
    if (
        !hasInjectedProvider &&
        !aiProvider &&
        mode === 'demo' &&
        !process.env.AI_CONNECTOR
    ) {
        aiProvider = createStubProvider();
        console.info(
            'Miru AI: using local stub connector (set AI_API_KEY in server/.env for live Gemini).',
        );
    }
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (
        mode === 'live' &&
        !options.liveStore &&
        !options.ai?.verify &&
        (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey)
    ) {
        throw new Error(
            'MIRU_BACKEND_MODE=live requires SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.',
        );
    }

    const liveStore: LiveStore =
        options.liveStore ||
        createSupabaseLiveStore({
            supabaseUrl,
            supabaseAnonKey,
            supabaseServiceRoleKey,
        });
    const verifyToken =
        options.ai?.verify ||
        createSupabaseTokenVerifier({ supabaseUrl, supabaseAnonKey });
    const hasLiveVerifier = Boolean(
        options.ai?.verify || (supabaseUrl && supabaseAnonKey),
    );
    const rateNow = options.ai?.rateLimitNow || (() => Date.now());
    const store =
        options.repository ||
        (await DemoStore.open(
            options.dataFile || join(root, '.data/state.json'),
        ));

    const releases = new Map<string, Release>();
    const target = async (): Promise<ReleaseTarget> => {
        if (options.configuration?.loadTarget) {
            const loaded = await options.configuration.loadTarget();
            if (loaded.kind === 'single') {
                releases.set(loaded.release.manifest.releaseId, loaded.release);
            } else {
                releases.set(
                    loaded.pediatric.manifest.releaseId,
                    loaded.pediatric,
                );
                releases.set(loaded.adult.manifest.releaseId, loaded.adult);
            }
            return loaded;
        }
        if (options.configuration) {
            const loaded = await options.configuration.load();
            releases.set(loaded.manifest.releaseId, loaded);
            return { kind: 'single', release: loaded };
        }
        const activeId = await activeReleaseId(root);
        if (releases.has(activeId)) {
            return { kind: 'single', release: releases.get(activeId)! };
        }
        const pedId = `${activeId}-pediatric`;
        const adultId = `${activeId}-adult`;
        if (releases.has(pedId) && releases.has(adultId)) {
            return {
                kind: 'pair',
                id: activeId,
                pediatric: releases.get(pedId)!,
                adult: releases.get(adultId)!,
            };
        }
        const loaded = await loadReleaseTarget(root, activeId);
        if (loaded.kind === 'single') {
            releases.set(loaded.release.manifest.releaseId, loaded.release);
        } else {
            releases.set(loaded.pediatric.manifest.releaseId, loaded.pediatric);
            releases.set(loaded.adult.manifest.releaseId, loaded.adult);
        }
        return loaded;
    };
    const release = async (id?: string) => {
        if (!id) return sharedRelease(await target());
        if (releases.has(id)) return releases.get(id)!;
        const loaded = await (options.configuration?.load(id) ||
            loadRelease(root, id));
        releases.set(loaded.manifest.releaseId, loaded);
        return loaded;
    };
    await target();
    const sampleRecipes = await loadSampleRecipes(root);

    const ctx: ServerContext = {
        root,
        mode,
        now,
        store,
        liveStore,
        release,
        target,
        sampleRecipes,
        aiProvider,
        verifyToken,
        hasLiveVerifier,
        resolveMinorLikelyOverride: options.ai?.resolveMinorLikely,
        rateLimiters: {
            allowUser: createRateLimiter(
                options.ai?.suggestionRateLimit ?? 25,
                60 * 60 * 1000,
                rateNow,
            ),
            allowIp: createRateLimiter(120, 60 * 60 * 1000, rateNow),
            allowChatUser: createRateLimiter(
                options.ai?.chatRateLimit ?? 30,
                60 * 60 * 1000,
                rateNow,
            ),
            allowChatIp: createRateLimiter(150, 60 * 60 * 1000, rateNow),
            allowPulseIp: createRateLimiter(
                options.pulse?.rateLimit ?? 180,
                60 * 60 * 1000,
                rateNow,
            ),
        },
        pulse: options.pulse,
        requestBrowser: new WeakMap<FastifyRequest, string>(),
    };

    const app = Fastify({
        logger: false,
        bodyLimit: 262144,
        trustProxy: options.trustProxy ?? false,
    });

    app.setErrorHandler((error, _request, reply) => {
        if (error instanceof ServiceError)
            return reply.code(HTTP_STATUS[error.code] ?? 500).send({
                error: {
                    code: error.code,
                    message: error.message,
                    retryable: [
                        'UNAVAILABLE',
                        'TIMEOUT',
                        'RATE_LIMITED',
                    ].includes(error.code),
                    ...(error.fieldErrors
                        ? { fieldErrors: error.fieldErrors }
                        : {}),
                    ...(error.existingEntry
                        ? { existingEntry: error.existingEntry }
                        : {}),
                    ...(error.requiresAgeInput
                        ? { requiresAgeInput: true }
                        : {}),
                    ...(error.options?.editLocked ? { editLocked: true } : {}),
                    ...(error.options?.midnightRollover
                        ? { midnightRollover: error.options.midnightRollover }
                        : {}),
                },
            });
        if (
            error instanceof z.ZodError ||
            (error as { statusCode?: number }).statusCode === 400
        )
            return reply.code(400).send({
                error: {
                    code: 'VALIDATION',
                    message: 'Check the submitted fields and try again.',
                    retryable: false,
                },
            });
        return reply.code(500).send({
            error: {
                code: 'UNEXPECTED',
                message:
                    mode === 'demo'
                        ? 'The demo could not complete that request. Your saved check-ins have not been replaced.'
                        : 'Miru could not complete that request. Your saved check-ins have not been replaced.',
                retryable: true,
            },
        });
    });

    app.addHook('onRequest', async (request, reply) => {
        if (!request.url.startsWith('/api/')) return;
        reply.header('Cache-Control', 'no-store');
        const simulated = options.scenario?.(request);
        if (simulated?.delayMs)
            await new Promise((done) => setTimeout(done, simulated.delayMs));
        if (simulated?.error)
            throw new ServiceError(
                simulated.error,
                'The demo service is temporarily unavailable. Try again.',
            );

        const pathname = request.url.split('?')[0]!;
        // Keep public catalog reads write-free in both modes.
        if (isPublicCatalogRoute(pathname)) return;

        let token = request.headers.cookie
            ?.split(';')
            .map((part) => part.trim())
            .find((part) => part.startsWith('miru-demo='))
            ?.slice(10);
        const existing = token && store.snapshot().browserSessions[token];

        // Keep public Clearing Pulse reads write-free for guests while still
        // attaching an active demo session cookie when present.
        if (
            pathname === '/api/v1/pulse' ||
            pathname.startsWith('/api/v1/pulse/')
        ) {
            if (existing && existing.expiresAt > now().getTime()) {
                ctx.requestBrowser.set(request, token!);
            }
            return;
        }

        // In live mode, keep anonymous account/history/profile reads and
        // Bearer-authenticated requests free of local JSON store writes when no
        // cookie is active.
        if (
            mode === 'live' &&
            !existing &&
            (extractBearerToken(request) !== null ||
                pathname === '/api/v1/account' ||
                pathname === '/api/v1/account/clear' ||
                pathname === '/api/v1/account/export' ||
                pathname === '/api/v1/auth/preview' ||
                pathname === '/api/v1/auth/signout' ||
                pathname === '/api/v1/profile' ||
                pathname === '/api/v1/profile/skip' ||
                pathname === '/api/v1/preferences' ||
                pathname === '/api/v1/wallet' ||
                pathname.startsWith('/api/v1/wardrobe/') ||
                pathname === '/api/v1/badges' ||
                pathname.startsWith('/api/v1/recaps/') ||
                pathname === '/api/v1/met-forms' ||
                pathname === '/api/v1/reflections' ||
                pathname.startsWith('/api/v1/reflections/'))
        ) {
            return;
        }

        if (
            existing &&
            existing.expiresAt <= now().getTime() &&
            ![
                '/api/v1/account',
                '/api/v1/auth/preview',
                '/api/v1/auth/signout',
            ].includes(pathname)
        ) {
            throw new ServiceError(
                'UNAUTHENTICATED',
                'Your demo session expired. Open the account preview again.',
            );
        }
        if (!existing || existing.expiresAt <= now().getTime()) {
            token = randomUUID();
            const headerTz = request.headers['x-miru-timezone'];
            const initialTimeZone =
                typeof headerTz === 'string' && isValidTimeZone(headerTz)
                    ? headerTz.trim()
                    : null;
            await store.update((state) => {
                const ownerId = newOwner(state);
                if (initialTimeZone) {
                    state.owners[ownerId].preferences.timeZone =
                        initialTimeZone;
                }
                state.browserSessions[token!] = {
                    ownerId,
                    signedIn: false,
                    firstLoginSetupPending: false,
                    lastAccountId: existing
                        ? existing.lastAccountId ||
                          (existing.signedIn ? existing.ownerId : null)
                        : null,
                    timeZone: initialTimeZone,
                    expiresAt: now().getTime() + 86400000,
                };
            });
            const secure = request.protocol === 'https' ? '; Secure' : '';
            reply.header(
                'Set-Cookie',
                `miru-demo=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${secure}`,
            );
        }
        ctx.requestBrowser.set(request, token!);
    });

    registerCatalogRoutes(app, ctx);
    registerAccountRoutes(app, ctx);
    registerCheckinRoutes(app, ctx);
    registerHistoryRoutes(app, ctx);
    registerWardrobeRoutes(app, ctx);
    registerBadgeRoutes(app, ctx);
    registerRecapRoutes(app, ctx);
    registerPulseRoutes(app, ctx);
    registerAiRoutes(app, ctx);

    const serveClientStatic = createClientStaticHandler(options.clientDistDir);

    app.setNotFoundHandler(async (request, reply) => {
        if (serveClientStatic && (await serveClientStatic(request, reply))) {
            return;
        }
        return reply.code(404).send({
            error: {
                code: 'NOT_FOUND',
                message:
                    mode === 'demo'
                        ? 'That demo API resource was not found.'
                        : 'That API resource was not found.',
                retryable: false,
            },
        });
    });
    return app;
}
