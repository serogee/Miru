import Fastify, { type FastifyRequest, type FastifyReply } from 'fastify';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
    AccountSchema,
    AiTargetSchema,
    ProfileSchema,
    PreferencesSchema,
    DraftInputSchema,
    SubmitInputSchema,
    SampleReplacementSchema,
    emptyProfile,
    SessionSchema,
    ResultSchema,
    ReflectionSchema,
    FormSchema,
    ProfileResponseSchema,
    type AiTarget,
    type CheckinSession,
} from '../../shared/contracts.ts';
import {
    displayCopy,
    presentAnswer,
    presentReflection,
    presentResult,
} from '../../shared/presentation.ts';
import { loadSampleRecipes, seedSampleWeeks } from './samples.ts';
import {
    calculate,
    publicForm,
    displayQuestions,
    answerRows,
    validateAnswers,
    validateProfile,
} from './assessment.ts';
import { activeReleaseId, loadRelease, sha256 } from './config.ts';
import type { Release } from './model.ts';
import { calendarDay, today, weekRange, completedYears } from './dates.ts';
import {
    DemoStore,
    type State,
    type StoredReflection,
    type CheckinRecord,
    type DemoRepository,
} from './store.ts';
import { ServiceError } from './errors.ts';
import {
    createSupabaseTokenVerifier,
    extractBearerToken,
    resolveSignedInCaller,
    type ResolvedCaller,
} from './auth/resolve.ts';
import {
    createSupabaseLiveStore,
    isMinorFromProfile,
    type LiveStore,
} from './store/supabase.ts';
import { createProviderFromEnv } from './connectors/registry.ts';
import { personaFor } from './mimu-context.ts';
import {
    BLOCKED_REPLY,
    buildChatPrompt,
    buildPayload,
    buildSystemPrompt,
    buildUserMessage,
    CHAT_FALLBACK_REPLY,
    CHAT_MAX_TOKENS,
    createRateLimiter,
    CRISIS_REPLY,
    splitIntoChunks,
    STATIC_SUGGESTIONS,
    validateChatReply,
    validateResponse,
    validateTranscript,
    validateUserText,
    type AIProvider,
    type ChatOutcome,
} from './ai.ts';

type AiOptions = {
    /** Injected provider for tests; otherwise built from env. */
    provider?: AIProvider;
    /** Injected token verifier returning the user id, or null. */
    verify?: (token: string) => Promise<string | null>;
    /** Optional override for live profile lookup in tests. */
    resolveMinorLikely?: (caller: ResolvedCaller) => Promise<boolean>;
    rateLimitNow?: () => number;
};

type Options = {
    root: string;
    mode?: 'demo' | 'live';
    dataFile?: string;
    repository?: DemoRepository;
    liveStore?: LiveStore;
    configuration?: { load(releaseId?: string): Promise<Release> };
    now?: () => Date;
    scenario?: (request: FastifyRequest) =>
        | {
              delayMs?: number;
              error?: 'UNAVAILABLE' | 'RATE_LIMITED' | 'TIMEOUT';
          }
        | undefined;
    ai?: AiOptions;
};
const defaultPreferences = {
    weekStartsOn: 1,
    reducedMotion: false,
    suggestions: false,
    autoAdvance: true,
};
function reflectionDto(value: unknown) {
    return presentReflection(ReflectionSchema.parse(value));
}
export async function createApp(options: Options) {
    const root = resolve(options.root);
    const mode: 'demo' | 'live' =
        options.mode ??
        (process.env.MIRU_BACKEND_MODE === 'live' ? 'live' : 'demo');
    const now = options.now || (() => new Date());

    // AI provider: injected in tests, otherwise selected by server-only env.
    const aiProvider: AIProvider | undefined =
        options.ai?.provider || createProviderFromEnv();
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
    const rateNow = options.ai?.rateLimitNow || (() => Date.now());
    const allowUser = createRateLimiter(5, 60 * 60 * 1000, rateNow);
    const allowIp = createRateLimiter(30, 60 * 60 * 1000, rateNow);
    const allowChatUser = createRateLimiter(12, 60 * 60 * 1000, rateNow);
    const allowChatIp = createRateLimiter(60, 60 * 60 * 1000, rateNow);
    const store =
        options.repository ||
        (await DemoStore.open(
            options.dataFile || join(root, '.data/state.json'),
        ));
    const releases = new Map<string, Release>();
    const media = new Map<string, string>();
    const release = async (id?: string) => {
        if (!id && !options.configuration) id = await activeReleaseId(root);
        if (id && releases.has(id)) return releases.get(id)!;
        const loaded = await (options.configuration?.load(id) ||
            loadRelease(root, id));
        releases.set(loaded.manifest.releaseId, loaded);
        Object.entries(loaded.manifest.assets).forEach(([file, hash]) =>
            media.set(file, hash),
        );
        return loaded;
    };
    await release();
    const sampleRecipes = await loadSampleRecipes(root);
    const app = Fastify({ logger: false, bodyLimit: 262144 });
    const requestBrowser = new WeakMap<FastifyRequest, string>();
    const actor = (state: State, request: FastifyRequest, signedIn = false) => {
        const session = state.browserSessions[requestBrowser.get(request)!];
        if (!session || session.expiresAt <= now().getTime())
            throw new ServiceError(
                'UNAUTHENTICATED',
                'Your demo session expired. Open the account preview again.',
                401,
            );
        if (signedIn && !session.signedIn)
            throw new ServiceError(
                'UNAUTHENTICATED',
                'Continue with the demo account to save your check-in.',
                401,
            );
        return session;
    };
    const owner = (state: State, request: FastifyRequest, signedIn = false) =>
        state.owners[actor(state, request, signedIn).ownerId];
    const checkin = (state: State, request: FastifyRequest, id: string) => {
        const record = state.checkins[id];
        if (!record)
            throw new ServiceError(
                'NOT_FOUND',
                'That check-in is no longer available.',
                404,
            );
        if (record.ownerId !== actor(state, request).ownerId)
            throw new ServiceError(
                'FORBIDDEN',
                'This check-in belongs to another demo session.',
                403,
            );
        if (record.expiresAt <= now().getTime())
            throw new ServiceError(
                'UNAUTHENTICATED',
                'This draft expired. Start another check-in.',
                401,
            );
        return record;
    };
    const reflection = (state: State, request: FastifyRequest, id: string) => {
        const browser = actor(state, request, true);
        const record = state.reflections[id];
        if (!record)
            throw new ServiceError(
                'NOT_FOUND',
                'That saved check-in was not found.',
                404,
            );
        if (record.ownerId !== browser.ownerId)
            throw new ServiceError(
                'FORBIDDEN',
                'This check-in belongs to another demo session.',
                403,
            );
        return record;
    };
    const answersDto = async (record: StoredReflection) => {
        const config = await release(record.summary.result.releaseId);
        const categories = new Map(
            config.questions.questions.map((q) => [q.id, q.categoryId]),
        );
        return {
            releaseId: record.summary.result.releaseId,
            note: record.note,
            answers: record.answers.map((a) =>
                presentAnswer({
                    ...a,
                    categoryId: a.categoryId || categories.get(a.questionId),
                }),
            ),
        };
    };
    const sessionDto = async (
        record: CheckinRecord,
    ): Promise<CheckinSession> => {
        const config = await release(record.releaseId);
        return SessionSchema.parse({
            id: record.id,
            releaseId: record.releaseId,
            questionnaireVersion: config.questions.version,
            weekStart: record.weekStart,
            weekEnd: record.weekEnd,
            revision: record.revision,
            retakeId: record.retakeId,
            categories: config.questions.categories.map((c) => ({
                ...c,
                label: displayCopy(c.label),
                description: displayCopy(c.description),
            })),
            questions: displayQuestions(config),
            answers:
                record.retakeId && record.revision === 0 ? [] : record.answers,
            note: record.note,
        });
    };
    const accountDto = (state: State, request: FastifyRequest) => {
        const browser = actor(state, request);
        const account = state.owners[browser.ownerId];
        return AccountSchema.parse({
            signedIn: browser.signedIn,
            demo: mode === 'demo',
            mode,
            capabilities:
                mode === 'demo'
                    ? {
                          authProviders: ['demo'],
                          sampleSeeding: true,
                          demoImpersonation: true,
                      }
                    : {
                          authProviders: ['google'],
                          sampleSeeding: false,
                          demoImpersonation: false,
                      },
            displayName: state.profiles[account.profileId].displayName,
            profileRevision: account.profileRevision,
            preferences: account.preferences,
            setupStatus: account.setupStatus,
            needsProfileSetup:
                browser.signedIn && browser.firstLoginSetupPending,
        });
    };
    async function measurementGuidance() {
        const [minimum, maximum] = (await release()).bodyRules
            .supportedAgeYears;
        return `Build selection uses BMI for age at measurement, for ages ${minimum} through ${maximum}. This is a customizable artwork rule, not a health assessment.`;
    }
    function newOwner(state: State) {
        const id = randomUUID(),
            profileId = randomUUID();
        state.profiles[profileId] = structuredClone(emptyProfile);
        state.owners[id] = {
            id,
            profileId,
            profileRevision: 0,
            preferences: structuredClone(defaultPreferences),
            setupStatus: 'not-started',
            hasSignedIn: false,
            seededSamplesVersion: null,
        };
        return id;
    }
    app.setErrorHandler((error, _request, reply) => {
        if (error instanceof ServiceError)
            return reply.code(error.status).send({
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
                    'The demo could not complete that request. Your saved check-ins have not been replaced.',
                retryable: true,
            },
        });
    });
    app.addHook('onRequest', async (request, reply) => {
        if (!request.url.startsWith('/api/')) return;
        reply.header('Cache-Control', 'no-store');
        const simulated = options.scenario?.(request);
        if (simulated?.delayMs)
            await new Promise((resolve) =>
                setTimeout(resolve, simulated.delayMs),
            );
        if (simulated?.error)
            throw new ServiceError(
                simulated.error,
                'The demo service is temporarily unavailable. Try again.',
                simulated.error === 'RATE_LIMITED' ? 429 : 503,
            );
        let token = request.headers.cookie
            ?.split(';')
            .map((part) => part.trim())
            .find((part) => part.startsWith('miru-demo='))
            ?.slice(10);
        const existing = token && store.snapshot().browserSessions[token];
        if (
            existing &&
            existing.expiresAt <= now().getTime() &&
            ![
                '/api/v1/account',
                '/api/v1/auth/preview',
                '/api/v1/auth/signout',
            ].includes(request.url.split('?')[0])
        ) {
            throw new ServiceError(
                'UNAUTHENTICATED',
                'Your demo session expired. Open the account preview again.',
                401,
            );
        }
        if (!existing || existing.expiresAt <= now().getTime()) {
            token = randomUUID();
            await store.update((state) => {
                state.browserSessions[token!] = {
                    ownerId: newOwner(state),
                    signedIn: false,
                    firstLoginSetupPending: false,
                    lastAccountId: existing
                        ? existing.lastAccountId ||
                          (existing.signedIn ? existing.ownerId : null)
                        : null,
                    expiresAt: now().getTime() + 86400000,
                };
            });
            reply.header(
                'Set-Cookie',
                `miru-demo=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`,
            );
        }
        requestBrowser.set(request, token!);
    });
    app.get('/health', async () => ({ status: 'ok', mode }));

    const resolveBrowserOwnerId = (request: FastifyRequest): string | null => {
        const token = requestBrowser.get(request);
        if (!token) return null;
        const session = store.snapshot().browserSessions[token];
        if (!session || session.expiresAt <= now().getTime()) return null;
        return session.ownerId;
    };
    const resolveDemoUserId = (request: FastifyRequest): string | null => {
        const token = requestBrowser.get(request);
        if (!token) return null;
        const session = store.snapshot().browserSessions[token];
        if (
            !session ||
            !session.signedIn ||
            session.expiresAt <= now().getTime()
        )
            return null;
        return session.ownerId;
    };
    const hasLiveVerifier = Boolean(
        options.ai?.verify || (supabaseUrl && supabaseAnonKey),
    );
    const resolveLiveBearer = async (
        request: FastifyRequest,
    ): Promise<{ userId: string; token: string } | null> => {
        const token = extractBearerToken(request);
        if (!token) return null;
        if (mode === 'demo' && !hasLiveVerifier) return null;
        const userId = await verifyToken(token);
        if (!userId)
            throw new ServiceError(
                'UNAUTHENTICATED',
                'Sign in again to continue.',
                401,
            );
        return { userId, token };
    };
    const resolveMinorLikely = async (
        caller: ResolvedCaller,
    ): Promise<boolean> => {
        if (options.ai?.resolveMinorLikely)
            return options.ai.resolveMinorLikely(caller);
        if (caller.kind === 'demo') {
            const snapshot = store.snapshot();
            const account = snapshot.owners[caller.userId];
            const profile = account
                ? snapshot.profiles[account.profileId]
                : null;
            return isMinorFromProfile(profile, now());
        }
        const profile = await liveStore.readProfile(
            caller.userId,
            caller.token,
        );
        return isMinorFromProfile(profile, now());
    };
    const catalogFormFor = async (formCode: string) => {
        const { code } = personaFor(formCode);
        if (!code) return undefined;
        const config = await release();
        const form = publicForm(config, code);
        return form
            ? { formName: form.name, formDescription: form.description }
            : undefined;
    };
    const resolveAiTarget = async (
        caller: ResolvedCaller,
        request: FastifyRequest,
        target: AiTarget,
    ) => {
        if (target.kind === 'reflection') {
            if (caller.kind === 'demo') {
                const record = store.snapshot().reflections[target.id];
                if (!record)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That saved check-in was not found.',
                        404,
                    );
                if (record.ownerId !== caller.userId)
                    throw new ServiceError(
                        'FORBIDDEN',
                        'This check-in belongs to another account.',
                        403,
                    );
                const years = record.summary.result.body.ageAtMeasurementYears;
                return {
                    reflection: record.summary,
                    formName: record.summary.result.name,
                    formDescription: record.summary.result.description,
                    minorLikely: years === null || years < 18,
                };
            }
            const found = await liveStore.readReflection(
                target.id,
                caller.userId,
                caller.token,
            );
            if (!found)
                throw new ServiceError(
                    'NOT_FOUND',
                    'That saved check-in was not found.',
                    404,
                );
            const years = found.result.body.ageAtMeasurementYears;
            return {
                reflection: found,
                formName: found.result.name,
                formDescription: found.result.description,
                minorLikely: years === null || years < 18,
            };
        }
        const snapshot = store.snapshot();
        const record = snapshot.checkins[target.checkinId];
        if (!record)
            throw new ServiceError(
                'NOT_FOUND',
                'That check-in is no longer available.',
                404,
            );
        if (record.expiresAt <= now().getTime())
            throw new ServiceError(
                'UNAUTHENTICATED',
                'This draft expired. Start another check-in.',
                401,
            );
        if (caller.kind === 'live') {
            if (record.liveUserId !== null) {
                if (record.liveUserId !== caller.userId)
                    throw new ServiceError(
                        'FORBIDDEN',
                        'This check-in belongs to another account.',
                        403,
                    );
            } else if (record.ownerId !== resolveBrowserOwnerId(request)) {
                throw new ServiceError(
                    'FORBIDDEN',
                    'This check-in belongs to another session.',
                    403,
                );
            }
        } else if (record.ownerId !== caller.userId) {
            throw new ServiceError(
                'FORBIDDEN',
                'This check-in belongs to another demo session.',
                403,
            );
        }
        const preview = Object.values(record.submissions).find(
            (s) => s.preview.summary.id === target.previewId,
        )?.preview;
        if (!preview)
            throw new ServiceError(
                'NOT_FOUND',
                'That unsaved result is no longer available.',
                404,
            );
        const minorLikely = await resolveMinorLikely(caller);
        const code =
            preview.summary.result.code ||
            preview.summary.result.weeklyCode ||
            'Partial';
        const catalog = await catalogFormFor(code);
        return {
            reflection: preview.summary,
            formName: catalog?.formName,
            formDescription: catalog?.formDescription,
            minorLikely,
        };
    };

    // AI wellbeing suggestions. Signed-in users only. The server resolves
    // owned result context and minor safety from the target id.
    app.post('/api/v1/ai/suggestions', async (request) => {
        const caller = await resolveSignedInCaller(request, {
            mode,
            verifyToken,
            resolveDemoUserId,
        });
        if (!caller)
            throw new ServiceError(
                'UNAUTHENTICATED',
                'Sign in to get suggestions.',
                401,
            );
        if (!allowUser(caller.userId) || !allowIp(request.ip))
            throw new ServiceError(
                'RATE_LIMITED',
                'Too many suggestions. Try again later.',
                429,
            );
        const parsed = z
            .object({ target: AiTargetSchema })
            .strict()
            .safeParse(request.body);
        if (!parsed.success)
            throw new ServiceError(
                'VALIDATION',
                'The suggestion request was not valid.',
                400,
            );
        const resolvedTarget = await resolveAiTarget(
            caller,
            request,
            parsed.data.target,
        );
        if (!aiProvider)
            return {
                status: 'fallback',
                reason: 'unavailable',
                ...STATIC_SUGGESTIONS,
            };
        try {
            const payload = {
                ...buildPayload(resolvedTarget.reflection),
                minorLikely: resolvedTarget.minorLikely,
            };
            const resolved = personaFor(payload.formCode);
            const raw = await aiProvider({
                system: buildSystemPrompt(
                    resolvedTarget.minorLikely,
                    resolved.persona,
                    resolved.state,
                ),
                user: buildUserMessage(payload),
                maxTokens: 400,
            });
            return validateResponse(raw);
        } catch {
            return {
                status: 'fallback',
                reason: 'error',
                ...STATIC_SUGGESTIONS,
            };
        }
    });

    // Multi-turn follow-up chat. Signed-in users only. The server resolves
    // owned result context from the target id and validates the whole reply
    // before streaming SSE chunks.
    app.post('/api/v1/ai/chat', async (request, reply) => {
        const caller = await resolveSignedInCaller(request, {
            mode,
            verifyToken,
            resolveDemoUserId,
        });
        if (!caller)
            throw new ServiceError(
                'UNAUTHENTICATED',
                'Sign in to chat about this result.',
                401,
            );
        if (!allowChatUser(caller.userId) || !allowChatIp(request.ip))
            throw new ServiceError(
                'RATE_LIMITED',
                'Too many messages. Try again later.',
                429,
            );
        const body = request.body as Record<string, unknown> | undefined;
        const target = body ? AiTargetSchema.safeParse(body.target) : null;
        const turns = body ? validateTranscript(body.turns) : null;
        if (!target?.success || !turns)
            throw new ServiceError(
                'VALIDATION',
                'The chat request was not valid.',
                400,
            );
        const resolvedTarget = await resolveAiTarget(
            caller,
            request,
            target.data,
        );

        const outcome: ChatOutcome = await (async () => {
            // Only the newest message can trigger a canned reply. Earlier
            // sensitive turns were already answered, so replaying the guard
            // over the whole transcript would trap the chat in that reply.
            const guard = validateUserText(turns.at(-1)!.text);
            if (guard.kind === 'crisis')
                return {
                    status: 'fallback',
                    reason: 'crisis',
                    text: CRISIS_REPLY,
                };
            if (guard.kind === 'blocked')
                return {
                    status: 'fallback',
                    reason: 'blocked',
                    text: BLOCKED_REPLY,
                };
            if (!aiProvider)
                return {
                    status: 'fallback',
                    reason: 'unavailable',
                    text: CHAT_FALLBACK_REPLY,
                };
            try {
                // Keep already-handled sensitive text out of the model prompt.
                const safeTurns = turns.map((turn, index) => {
                    if (turn.role !== 'user' || index === turns.length - 1)
                        return turn;
                    return validateUserText(turn.text).kind === 'ok'
                        ? turn
                        : {
                              role: turn.role,
                              text: '[a sensitive question handled earlier]',
                          };
                });
                const payload = {
                    ...buildPayload(resolvedTarget.reflection),
                    minorLikely: resolvedTarget.minorLikely,
                };
                const prompt = buildChatPrompt(payload, safeTurns, {
                    formName: resolvedTarget.formName,
                    formDescription: resolvedTarget.formDescription,
                    mode,
                });
                const raw = await aiProvider({
                    system: prompt.system,
                    user: prompt.user,
                    maxTokens: CHAT_MAX_TOKENS,
                    responseMimeType: 'text/plain',
                });
                const text = validateChatReply(raw);
                return text
                    ? { status: 'ok', text }
                    : {
                          status: 'fallback',
                          reason: 'error',
                          text: CHAT_FALLBACK_REPLY,
                      };
            } catch {
                return {
                    status: 'fallback',
                    reason: 'error',
                    text: CHAT_FALLBACK_REPLY,
                };
            }
        })();

        reply.header('Content-Type', 'text/event-stream; charset=utf-8');
        reply.header('Cache-Control', 'no-cache');
        reply.header('X-Accel-Buffering', 'no');
        async function* frames() {
            for (const text of splitIntoChunks(outcome.text))
                yield `data: ${JSON.stringify({ type: 'delta', text })}\n\n`;
            const final =
                outcome.status === 'ok'
                    ? { type: 'done', status: 'ok' }
                    : {
                          type: 'done',
                          status: 'fallback',
                          reason: outcome.reason,
                      };
            yield `data: ${JSON.stringify(final)}\n\n`;
        }
        return Readable.from(frames());
    });
    app.get('/api/v1/account', async (request) => {
        const liveCaller = await resolveLiveBearer(request);
        if (liveCaller) {
            const [profile, settings] = await Promise.all([
                liveStore.readProfile(liveCaller.userId, liveCaller.token),
                liveStore.readSettings(liveCaller.userId, liveCaller.token),
            ]);
            return AccountSchema.parse({
                signedIn: true,
                demo: false,
                mode,
                capabilities:
                    mode === 'demo'
                        ? {
                              authProviders: ['demo'],
                              sampleSeeding: true,
                              demoImpersonation: true,
                          }
                        : {
                              authProviders: ['google'],
                              sampleSeeding: false,
                              demoImpersonation: false,
                          },
                displayName: profile?.displayName ?? '',
                profileRevision: 0,
                preferences: settings ?? defaultPreferences,
                setupStatus: profile ? 'completed' : 'not-started',
                needsProfileSetup: !profile,
            });
        }
        return accountDto(store.snapshot(), request);
    });
    app.post('/api/v1/auth/preview', async (request) => {
        if (mode === 'live')
            throw new ServiceError(
                'FORBIDDEN',
                'Demo sign-in is disabled in live mode.',
                403,
            );
        const input = z
            .object({ mode: z.enum(['first', 'returning']) })
            .strict()
            .parse(request.body);
        const config = await release();
        await store.update((state) => {
            const browser = actor(state, request);
            if (
                input.mode === 'returning' &&
                browser.lastAccountId &&
                state.owners[browser.lastAccountId]
            ) {
                const guestOwner = browser.ownerId;
                browser.ownerId = browser.lastAccountId;
                Object.values(state.checkins)
                    .filter((c) => c.ownerId === guestOwner)
                    .forEach((c) => {
                        c.ownerId = browser.ownerId;
                        Object.values(c.submissions).forEach((submission) => {
                            submission.preview.ownerId = browser.ownerId;
                        });
                    });
                if (
                    guestOwner !== browser.ownerId &&
                    !Object.values(state.browserSessions).some(
                        (session) => session.ownerId === guestOwner,
                    )
                )
                    delete state.owners[guestOwner];
            }
            const account = state.owners[browser.ownerId];
            browser.firstLoginSetupPending = !account.hasSignedIn;
            if (browser.firstLoginSetupPending)
                account.setupStatus = 'not-started';
            account.hasSignedIn = true;
            browser.signedIn = true;
            browser.lastAccountId = browser.ownerId;
            seedSampleWeeks(
                state,
                browser.ownerId,
                config,
                sampleRecipes,
                now(),
            );
        });
        return accountDto(store.snapshot(), request);
    });
    app.post('/api/v1/auth/signout', async (request) => {
        await store.update((state) => {
            const browser = actor(state, request);
            browser.lastAccountId = browser.signedIn
                ? browser.ownerId
                : browser.lastAccountId;
            browser.ownerId = newOwner(state);
            browser.signedIn = false;
            browser.firstLoginSetupPending = false;
        });
        return accountDto(store.snapshot(), request);
    });
    app.get('/api/v1/profile', async (request) => {
        const liveCaller = await resolveLiveBearer(request);
        if (liveCaller) {
            const profile =
                (await liveStore.readProfile(
                    liveCaller.userId,
                    liveCaller.token,
                )) ?? emptyProfile;
            return ProfileResponseSchema.parse({
                measurementGuidance: await measurementGuidance(),
                profile,
                revision: 0,
                ageYears: profile.dateOfBirth
                    ? completedYears(profile.dateOfBirth, today(now()))
                    : null,
            });
        }
        const state = store.snapshot(),
            account = owner(state, request);
        const profile = state.profiles[account.profileId];
        return ProfileResponseSchema.parse({
            measurementGuidance: await measurementGuidance(),
            profile,
            revision: account.profileRevision,
            ageYears: profile.dateOfBirth
                ? completedYears(profile.dateOfBirth, today(now()))
                : null,
        });
    });
    app.put('/api/v1/profile', async (request) => {
        const input = z
            .object({
                profile: ProfileSchema,
                expectedRevision: z.number().int(),
            })
            .strict()
            .parse(request.body);
        const profile = validateProfile(input.profile, now());
        const liveCaller = await resolveLiveBearer(request);
        if (liveCaller) {
            const saved = await liveStore.writeProfile(
                liveCaller.userId,
                liveCaller.token,
                profile,
            );
            return ProfileResponseSchema.parse({
                measurementGuidance: await measurementGuidance(),
                profile: saved,
                revision: 0,
                ageYears: saved.dateOfBirth
                    ? completedYears(saved.dateOfBirth, today(now()))
                    : null,
            });
        }
        await store.update((state) => {
            const account = owner(state, request);
            if (account.profileRevision !== input.expectedRevision)
                throw new ServiceError(
                    'CONFLICT',
                    'The profile changed. Reload it before saving.',
                    409,
                );
            const id = randomUUID();
            state.profiles[id] = profile;
            account.profileId = id;
            account.profileRevision++;
            account.setupStatus = 'completed';
            actor(state, request).firstLoginSetupPending = false;
        });
        const state = store.snapshot(),
            account = owner(state, request);
        return ProfileResponseSchema.parse({
            measurementGuidance: await measurementGuidance(),
            profile,
            revision: account.profileRevision,
            ageYears: profile.dateOfBirth
                ? completedYears(profile.dateOfBirth, today(now()))
                : null,
        });
    });
    app.post('/api/v1/profile/skip', async (request) => {
        const input = z
            .object({ expectedRevision: z.number().int() })
            .strict()
            .parse(request.body);
        const liveCaller = await resolveLiveBearer(request);
        if (liveCaller) {
            const existing = await liveStore.readProfile(
                liveCaller.userId,
                liveCaller.token,
            );
            if (!existing)
                await liveStore.writeProfile(
                    liveCaller.userId,
                    liveCaller.token,
                    emptyProfile,
                );
            const settings = await liveStore.readSettings(
                liveCaller.userId,
                liveCaller.token,
            );
            return AccountSchema.parse({
                signedIn: true,
                demo: false,
                mode,
                capabilities:
                    mode === 'demo'
                        ? {
                              authProviders: ['demo'],
                              sampleSeeding: true,
                              demoImpersonation: true,
                          }
                        : {
                              authProviders: ['google'],
                              sampleSeeding: false,
                              demoImpersonation: false,
                          },
                displayName: existing?.displayName ?? '',
                profileRevision: 0,
                preferences: settings ?? defaultPreferences,
                setupStatus: 'skipped',
                needsProfileSetup: false,
            });
        }
        await store.update((state) => {
            const account = owner(state, request);
            if (account.profileRevision !== input.expectedRevision)
                throw new ServiceError(
                    'CONFLICT',
                    'The profile changed. Reload it before continuing.',
                    409,
                );
            if (account.setupStatus === 'not-started')
                account.setupStatus = 'skipped';
            actor(state, request).firstLoginSetupPending = false;
        });
        return accountDto(store.snapshot(), request);
    });
    app.put('/api/v1/preferences', async (request) => {
        const input = PreferencesSchema.omit({ autoAdvance: true })
            .extend({ autoAdvance: z.boolean().optional() })
            .parse(request.body);
        const liveCaller = await resolveLiveBearer(request);
        if (liveCaller) {
            const current =
                (await liveStore.readSettings(
                    liveCaller.userId,
                    liveCaller.token,
                )) ?? defaultPreferences;
            const next = PreferencesSchema.parse({ ...current, ...input });
            return liveStore.writeSettings(
                liveCaller.userId,
                liveCaller.token,
                next,
            );
        }
        let preferences = input as z.infer<typeof PreferencesSchema>;
        await store.update((state) => {
            const account = owner(state, request);
            preferences = { ...account.preferences, ...input };
            account.preferences = preferences;
        });
        return preferences;
    });
    app.post('/api/v1/checkins', async (request) => {
        const input = z
            .object({
                weekDate: z.string().optional(),
                retakeId: z.string().optional(),
            })
            .strict()
            .parse(request.body || {});
        const liveCaller = await resolveLiveBearer(request);
        const liveOriginal =
            liveCaller && input.retakeId
                ? await liveStore.readStoredReflection(
                      input.retakeId,
                      liveCaller.userId,
                      liveCaller.token,
                  )
                : null;
        if (liveCaller && input.retakeId && !liveOriginal)
            throw new ServiceError(
                'NOT_FOUND',
                'That saved check-in was not found.',
                404,
            );
        const liveSettings = liveCaller
            ? await liveStore.readSettings(liveCaller.userId, liveCaller.token)
            : null;
        const active = await release();
        const result = await store.update(async (state) => {
            const account = owner(state, request);
            const original = liveCaller
                ? liveOriginal
                : input.retakeId
                  ? reflection(state, request, input.retakeId)
                  : null;
            if (
                input.weekDate &&
                calendarDay(input.weekDate) > calendarDay(today(now()))
            )
                throw new ServiceError(
                    'VALIDATION',
                    'Choose the current week or a past week.',
                );
            const range = original
                ? {
                      weekStart: original.summary.weekStart,
                      weekEnd: original.summary.weekEnd,
                  }
                : weekRange(
                      input.weekDate || today(now()),
                      liveSettings?.weekStartsOn ??
                          account.preferences.weekStartsOn,
                  );
            if (!original && !liveCaller) {
                const duplicate = Object.values(state.reflections).find(
                    (r) =>
                        r.ownerId === account.id &&
                        r.summary.weekStart === range.weekStart,
                );
                if (duplicate) {
                    const { id, weekStart, weekEnd } = duplicate.summary;
                    throw new ServiceError(
                        'CONFLICT',
                        'This week already has an entry. You can update it or choose another week.',
                        409,
                        undefined,
                        { id, weekStart, weekEnd },
                    );
                }
            }
            const existing = Object.values(state.checkins).find(
                (c) =>
                    c.ownerId === account.id &&
                    c.liveUserId === (liveCaller?.userId ?? null) &&
                    c.weekStart === range.weekStart &&
                    c.retakeId === (input.retakeId || null) &&
                    c.retakeRevision === (original?.summary.revision ?? null) &&
                    c.profileId ===
                        (original?.profileId || account.profileId) &&
                    c.expiresAt > now().getTime() &&
                    Object.keys(c.submissions).length === 0,
            );
            if (existing) return existing;
            const id = randomUUID();
            const record: CheckinRecord = {
                id,
                ownerId: account.id,
                liveUserId: liveCaller?.userId ?? null,
                profileId: original?.profileId || account.profileId,
                profileRevision:
                    original?.summary.result.profileRevision ??
                    account.profileRevision,
                releaseId:
                    original?.summary.result.releaseId ||
                    active.manifest.releaseId,
                ...range,
                revision: 0,
                answers: [],
                note: original?.note || '',
                retakeId: input.retakeId || null,
                replacesId: null,
                retakeRevision: original?.summary.revision ?? null,
                expiresAt: now().getTime() + 86400000,
                submissions: {},
            };
            await release(record.releaseId);
            state.checkins[id] = record;
            return record;
        });
        return sessionDto(result);
    });
    app.post<{ Params: { id: string } }>(
        '/api/v1/checkins/:id/profile',
        async (request) => {
            const input = z
                .object({ expectedRevision: z.number().int() })
                .strict()
                .parse(request.body);
            const record = await store.update((state) => {
                const original = checkin(state, request, request.params.id);
                const account = owner(state, request);
                if (
                    original.retakeId ||
                    Object.values(original.submissions).some(
                        (s) => !!state.reflections[s.preview.summary.id],
                    )
                )
                    return original;
                if (original.revision !== input.expectedRevision)
                    throw new ServiceError(
                        'CONFLICT',
                        'This draft changed. Reload it before applying your profile.',
                        409,
                    );
                if (original.profileId === account.profileId) return original;
                const previous = Object.values(state.checkins).find(
                    (c) =>
                        c.replacesId === original.id &&
                        c.ownerId === account.id &&
                        c.profileId === account.profileId &&
                        c.expiresAt > now().getTime(),
                );
                if (previous) return previous;
                const next: CheckinRecord = {
                    ...structuredClone(original),
                    id: randomUUID(),
                    profileId: account.profileId,
                    profileRevision: account.profileRevision,
                    replacesId: original.id,
                    revision: 0,
                    submissions: {},
                    expiresAt: now().getTime() + 86400000,
                };
                state.checkins[next.id] = next;
                return next;
            });
            return sessionDto(record);
        },
    );
    app.get<{ Params: { id: string } }>(
        '/api/v1/checkins/:id',
        async (request) =>
            sessionDto(checkin(store.snapshot(), request, request.params.id)),
    );
    app.put<{ Params: { id: string } }>(
        '/api/v1/checkins/:id/draft',
        async (request) => {
            const input = DraftInputSchema.parse(request.body);
            const current = checkin(
                store.snapshot(),
                request,
                request.params.id,
            );
            const config = await release(current.releaseId);
            validateAnswers(config, input.answers);
            const record = await store.update((state) => {
                const record = checkin(state, request, request.params.id);
                if (record.revision !== input.expectedRevision)
                    throw new ServiceError(
                        'CONFLICT',
                        'This draft changed. Reload the draft before retrying.',
                        409,
                    );
                record.answers = input.answers;
                record.note = input.note;
                record.revision++;
                return record;
            });
            return sessionDto(record);
        },
    );
    app.post<{ Params: { id: string } }>(
        '/api/v1/checkins/:id/submit',
        async (request) => {
            const input = SubmitInputSchema.parse(request.body);
            const liveCaller = await resolveLiveBearer(request);
            const current = checkin(
                store.snapshot(),
                request,
                request.params.id,
            );
            if (
                liveCaller &&
                current.liveUserId !== null &&
                current.liveUserId !== liveCaller.userId
            )
                throw new ServiceError(
                    'FORBIDDEN',
                    'This check-in belongs to another account.',
                    403,
                );
            const config = await release(current.releaseId);
            const liveProfile = liveCaller
                ? await liveStore.readProfile(
                      liveCaller.userId,
                      liveCaller.token,
                  )
                : null;
            const fingerprint = sha256(
                JSON.stringify({ answers: input.answers, note: input.note }),
            );
            const preview = await store.update((state) => {
                const record = checkin(state, request, request.params.id);
                if (
                    liveCaller &&
                    record.liveUserId !== null &&
                    record.liveUserId !== liveCaller.userId
                )
                    throw new ServiceError(
                        'FORBIDDEN',
                        'This check-in belongs to another account.',
                        403,
                    );
                if (liveCaller && record.liveUserId === null)
                    record.liveUserId = liveCaller.userId;
                const cached = record.submissions[input.idempotencyKey];
                if (cached) {
                    if (cached.fingerprint !== fingerprint)
                        throw new ServiceError(
                            'CONFLICT',
                            'This submission key was already used for different answers.',
                            409,
                        );
                    return cached.preview;
                }
                if (record.revision !== input.expectedRevision)
                    throw new ServiceError(
                        'CONFLICT',
                        'This draft changed. Reload it before submitting.',
                        409,
                    );
                validateAnswers(config, input.answers, true);
                const result = calculate(
                    config,
                    input.answers,
                    liveCaller
                        ? liveProfile || emptyProfile
                        : state.profiles[record.profileId],
                    record.profileRevision,
                );
                const timestamp = now().toISOString();
                const preview: StoredReflection = {
                    ownerId: record.ownerId,
                    profileId: record.profileId,
                    summary: {
                        id: randomUUID(),
                        weekStart: record.weekStart,
                        weekEnd: record.weekEnd,
                        createdAt: timestamp,
                        updatedAt: timestamp,
                        revision: 0,
                        sample:
                            !!record.retakeId &&
                            !!state.reflections[record.retakeId]?.summary
                                .sample,
                        sampleEdited:
                            !!record.retakeId &&
                            !!state.reflections[record.retakeId]?.summary
                                .sample,
                        result,
                    },
                    selections: input.answers,
                    answers: answerRows(config, input.answers),
                    note: input.note,
                };
                record.answers = input.answers;
                record.note = input.note;
                record.submissions[input.idempotencyKey] = {
                    fingerprint,
                    preview,
                };
                return preview;
            });
            return {
                previewId: preview.summary.id,
                reflection: reflectionDto(preview.summary),
            };
        },
    );
    app.get<{ Params: { id: string; previewId: string } }>(
        '/api/v1/checkins/:id/previews/:previewId',
        async (request) => {
            const record = checkin(
                store.snapshot(),
                request,
                request.params.id,
            );
            const preview = Object.values(record.submissions).find(
                (item) => item.preview.summary.id === request.params.previewId,
            )?.preview;
            if (!preview)
                throw new ServiceError(
                    'NOT_FOUND',
                    'That unsaved result is no longer available.',
                    404,
                );
            return {
                previewId: preview.summary.id,
                reflection: reflectionDto(preview.summary),
            };
        },
    );
    app.get<{ Params: { id: string; previewId: string } }>(
        '/api/v1/checkins/:id/previews/:previewId/answers',
        async (request) => {
            const record = checkin(
                store.snapshot(),
                request,
                request.params.id,
            );
            const preview = Object.values(record.submissions).find(
                (item) => item.preview.summary.id === request.params.previewId,
            )?.preview;
            if (!preview)
                throw new ServiceError(
                    'NOT_FOUND',
                    'That unsaved result is no longer available.',
                    404,
                );
            return answersDto(preview);
        },
    );
    app.post<{ Params: { id: string } }>(
        '/api/v1/checkins/:id/save',
        async (request) => {
            const input = z
                .object({
                    previewId: z.string(),
                    idempotencyKey: z.string().min(8).max(100),
                    replaceSample: SampleReplacementSchema.optional(),
                })
                .strict()
                .parse(request.body);
            const liveCaller = await resolveLiveBearer(request);
            if (liveCaller) {
                const snapshot = store.snapshot();
                const record = snapshot.checkins[request.params.id];
                if (!record)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That check-in is no longer available.',
                        404,
                    );
                if (record.expiresAt <= now().getTime())
                    throw new ServiceError(
                        'UNAUTHENTICATED',
                        'This draft expired. Start another check-in.',
                        401,
                    );
                if (record.liveUserId !== null) {
                    if (record.liveUserId !== liveCaller.userId)
                        throw new ServiceError(
                            'FORBIDDEN',
                            'This check-in belongs to another account.',
                            403,
                        );
                } else if (record.ownerId !== resolveBrowserOwnerId(request)) {
                    throw new ServiceError(
                        'FORBIDDEN',
                        'This check-in belongs to another session.',
                        403,
                    );
                }
                const submitted = Object.values(record.submissions).find(
                    (s) => s.preview.summary.id === input.previewId,
                )?.preview;
                if (!submitted)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'Calculate this check-in before saving it.',
                        404,
                    );
                if (record.liveUserId === null) {
                    await store.update((state) => {
                        const target = state.checkins[request.params.id];
                        if (target && target.liveUserId === null)
                            target.liveUserId = liveCaller.userId;
                    });
                }
                const saved = await liveStore.saveCheckin(
                    liveCaller.userId,
                    submitted,
                );
                return reflectionDto(saved);
            }
            if (mode === 'live')
                throw new ServiceError(
                    'UNAUTHENTICATED',
                    'Sign in to save your check-in.',
                    401,
                );
            const saved = await store.update((state) => {
                const account = owner(state, request, true);
                const record = checkin(state, request, request.params.id);
                const submitted = Object.values(record.submissions).find(
                    (s) => s.preview.summary.id === input.previewId,
                )?.preview;
                if (!submitted)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'Calculate this check-in before saving it.',
                        404,
                    );
                const key = account.id + ':' + input.idempotencyKey;
                const fingerprint = sha256(
                    record.id +
                        ':' +
                        input.previewId +
                        ':' +
                        JSON.stringify(input.replaceSample || null),
                );
                const cached = state.saveKeys[key];
                if (cached) {
                    if (cached.fingerprint !== fingerprint)
                        throw new ServiceError(
                            'CONFLICT',
                            'This save key was already used for another result.',
                            409,
                        );
                    const existing = state.reflections[cached.reflectionId];
                    if (!existing)
                        throw new ServiceError(
                            'CONFLICT',
                            'This saved entry was removed.',
                            409,
                        );
                    return existing.summary;
                }
                if (record.retakeId && input.replaceSample)
                    throw new ServiceError(
                        'VALIDATION',
                        'A retake cannot replace a different sample.',
                    );
                const old = record.retakeId
                    ? reflection(state, request, record.retakeId)
                    : input.replaceSample
                      ? reflection(state, request, input.replaceSample.id)
                      : null;
                if (
                    input.replaceSample &&
                    (!old?.summary.sample ||
                        old.summary.weekStart !== record.weekStart)
                )
                    throw new ServiceError(
                        'CONFLICT',
                        'Only a sample for this same week can be replaced.',
                        409,
                    );
                if (
                    old &&
                    old.summary.revision !==
                        (input.replaceSample?.expectedRevision ??
                            record.retakeRevision)
                )
                    throw new ServiceError(
                        'CONFLICT',
                        'This week was updated elsewhere. Its newer result is retained.',
                        409,
                    );
                const duplicate = Object.values(state.reflections).find(
                    (r) =>
                        r.ownerId === account.id &&
                        r.summary.weekStart === record.weekStart,
                );
                if (duplicate && duplicate.summary.id !== old?.summary.id)
                    throw new ServiceError(
                        'CONFLICT',
                        'This week already has a saved entry.',
                        409,
                    );
                const next = structuredClone(submitted);
                next.ownerId = account.id;
                if (old) {
                    next.summary.id = old.summary.id;
                    next.summary.createdAt = old.summary.createdAt;
                    next.summary.revision = old.summary.revision + 1;
                    (state.revisions[old.summary.id] ||= []).push(old);
                } else next.summary.revision = 1;
                next.summary.sample =
                    !!old?.summary.sample && !input.replaceSample;
                next.summary.sampleEdited = next.summary.sample;
                next.summary.updatedAt = now().toISOString();
                state.reflections[next.summary.id] = next;
                state.saveKeys[key] = {
                    fingerprint,
                    reflectionId: next.summary.id,
                };
                return next.summary;
            });
            return reflectionDto(saved);
        },
    );
    app.get('/api/v1/reflections', async (request) => {
        const query = z
            .object({
                source: z.enum(['saved', 'examples']).default('saved'),
                cursor: z.string().optional(),
                limit: z.coerce.number().int().min(1).max(50).default(20),
            })
            .strict()
            .parse(request.query);
        const liveCaller = await resolveLiveBearer(request);
        if (liveCaller) {
            const page = await liveStore.listReflections(
                liveCaller.userId,
                liveCaller.token,
                { cursor: query.cursor, limit: query.limit },
            );
            return {
                items: page.items.map((item) => reflectionDto(item)),
                nextCursor: page.nextCursor,
            };
        }
        const account = owner(store.snapshot(), request, true);
        const state = store.snapshot();
        const records = Object.values(state.reflections)
            .filter((r) => r.ownerId === account.id)
            .sort(
                (a, b) =>
                    b.summary.weekStart.localeCompare(a.summary.weekStart) ||
                    a.summary.id.localeCompare(b.summary.id),
            );
        const offset = query.cursor
            ? records.findIndex((r) => r.summary.id === query.cursor) + 1
            : 0;
        if (query.cursor && offset === 0)
            throw new ServiceError(
                'VALIDATION',
                'The history page is no longer available. Reload History.',
            );
        const page = records.slice(offset, offset + query.limit);
        return {
            items: page.map((r) => reflectionDto(r.summary)),
            nextCursor:
                offset + query.limit < records.length
                    ? page.at(-1)!.summary.id
                    : null,
        };
    });
    app.get<{ Params: { id: string } }>(
        '/api/v1/reflections/:id',
        async (request) => {
            const liveCaller = await resolveLiveBearer(request);
            if (liveCaller) {
                const found = await liveStore.readReflection(
                    request.params.id,
                    liveCaller.userId,
                    liveCaller.token,
                );
                if (!found)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That saved check-in was not found.',
                        404,
                    );
                return reflectionDto(found);
            }
            return reflectionDto(
                reflection(store.snapshot(), request, request.params.id)
                    .summary,
            );
        },
    );
    app.get<{ Params: { id: string } }>(
        '/api/v1/reflections/:id/answers',
        async (request) => {
            const liveCaller = await resolveLiveBearer(request);
            if (liveCaller) {
                const record = await liveStore.readStoredReflection(
                    request.params.id,
                    liveCaller.userId,
                    liveCaller.token,
                );
                if (!record)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That saved check-in was not found.',
                        404,
                    );
                return answersDto(record);
            }
            const record = reflection(
                store.snapshot(),
                request,
                request.params.id,
            );
            return answersDto(record);
        },
    );
    app.delete<{ Params: { id: string } }>(
        '/api/v1/reflections/:id',
        async (request) => {
            const input = z
                .object({ expectedRevision: z.number().int() })
                .strict()
                .parse(request.body);
            const liveCaller = await resolveLiveBearer(request);
            if (liveCaller) {
                const removed = await liveStore.deleteReflection(
                    request.params.id,
                    liveCaller.userId,
                    liveCaller.token,
                );
                if (!removed)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That saved check-in was not found.',
                        404,
                    );
                return { removed: true };
            }
            await store.update((state) => {
                owner(state, request, true);
                const record = reflection(state, request, request.params.id);
                if (record.summary.revision !== input.expectedRevision)
                    throw new ServiceError(
                        'CONFLICT',
                        'This entry changed. Reload before removing it.',
                        409,
                    );
                delete state.reflections[request.params.id];
                delete state.revisions[request.params.id];
            });
            return { removed: true };
        },
    );
    app.post<{ Params: { id: string } }>(
        '/api/v1/reflections/:id/export',
        async (request, reply) => {
            const liveCaller = await resolveLiveBearer(request);
            if (liveCaller) {
                const record = await liveStore.readStoredReflection(
                    request.params.id,
                    liveCaller.userId,
                    liveCaller.token,
                );
                if (!record)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That saved check-in was not found.',
                        404,
                    );
                return sendExport(record, request.body, reply, false);
            }
            return sendExport(
                reflection(store.snapshot(), request, request.params.id),
                request.body,
                reply,
                mode === 'demo',
            );
        },
    );
    app.post<{ Params: { id: string; previewId: string } }>(
        '/api/v1/checkins/:id/previews/:previewId/export',
        async (request, reply) => {
            const record = checkin(
                store.snapshot(),
                request,
                request.params.id,
            );
            const preview = Object.values(record.submissions).find(
                (s) => s.preview.summary.id === request.params.previewId,
            )?.preview;
            if (!preview)
                throw new ServiceError(
                    'NOT_FOUND',
                    'That unsaved result is no longer available.',
                    404,
                );
            return sendExport(preview, request.body, reply, mode === 'demo');
        },
    );
    app.post('/api/v1/account/clear', async (request) => {
        z.object({ confirm: z.enum(['clear-demo-data', 'clear-data']) })
            .strict()
            .parse(request.body);
        const liveCaller = await resolveLiveBearer(request);
        if (liveCaller) {
            await liveStore.clearUserData(liveCaller.userId, liveCaller.token);
            return AccountSchema.parse({
                signedIn: true,
                demo: false,
                mode,
                capabilities:
                    mode === 'demo'
                        ? {
                              authProviders: ['demo'],
                              sampleSeeding: true,
                              demoImpersonation: true,
                          }
                        : {
                              authProviders: ['google'],
                              sampleSeeding: false,
                              demoImpersonation: false,
                          },
                displayName: '',
                profileRevision: 0,
                preferences: defaultPreferences,
                setupStatus: 'not-started',
                needsProfileSetup: true,
            });
        }
        await store.update((state) => {
            const browser = actor(state, request);
            const id = browser.ownerId;
            for (const [key, record] of Object.entries(state.reflections))
                if (record.ownerId === id) {
                    delete state.reflections[key];
                    delete state.revisions[key];
                }
            for (const [key, record] of Object.entries(state.checkins))
                if (record.ownerId === id) delete state.checkins[key];
            for (const key of Object.keys(state.saveKeys))
                if (key.startsWith(id + ':')) delete state.saveKeys[key];
            browser.ownerId = newOwner(state);
            browser.lastAccountId = null;
            browser.signedIn = false;
            browser.firstLoginSetupPending = false;
            delete state.owners[id];
            const used = new Set([
                ...Object.values(state.owners).map((o) => o.profileId),
                ...Object.values(state.checkins).map((c) => c.profileId),
                ...Object.values(state.reflections).map((r) => r.profileId),
                ...Object.values(state.examples).map((r) => r.profileId),
                ...Object.values(state.revisions)
                    .flat()
                    .map((r) => r.profileId),
            ]);
            for (const key of Object.keys(state.profiles))
                if (!used.has(key)) delete state.profiles[key];
        });
        return accountDto(store.snapshot(), request);
    });
    app.get('/api/v1/forms', async () => {
        const config = await release();
        return {
            forms: config.forms.forms.map((form) =>
                FormSchema.parse(publicForm(config, form.code)),
            ),
        };
    });
    app.get<{ Params: { code: string } }>(
        '/api/v1/forms/:code',
        async (request) => {
            const config = await release();
            const form = publicForm(config, request.params.code);
            if (!form)
                throw new ServiceError(
                    'NOT_FOUND',
                    'Choose a Mimu from the form guide.',
                    404,
                );
            return FormSchema.parse(form);
        },
    );
    app.get<{ Params: { '*': string } }>('/media/*', async (request, reply) => {
        const file = request.params['*'];
        if (!media.has(file)) {
            for (const directory of await readdir(
                join(root, 'config/releases'),
                { withFileTypes: true },
            ))
                if (
                    directory.isDirectory() &&
                    /^[a-z0-9][a-z0-9.-]*$/.test(directory.name)
                )
                    await release(directory.name);
        }
        const hash = media.get(file);
        if (!hash)
            throw new ServiceError(
                'NOT_FOUND',
                'This artwork is unavailable.',
                404,
            );
        const bytes = await readFile(join(root, 'media', file));
        if (sha256(bytes) !== hash)
            throw new ServiceError(
                'UNAVAILABLE',
                'This artwork needs to be restored from its published version.',
                503,
            );
        return reply
            .header('ETag', `"${hash}"`)
            .header('Cache-Control', 'public, max-age=31536000, immutable')
            .type('image/png')
            .send(bytes);
    });
    app.setNotFoundHandler((_request, reply) =>
        reply.code(404).send({
            error: {
                code: 'NOT_FOUND',
                message: 'That demo API resource was not found.',
                retryable: false,
            },
        }),
    );
    return app;
}

function sendExport(
    record: StoredReflection,
    body: unknown,
    reply: FastifyReply,
    demo = true,
) {
    const input = z
        .object({
            answers: z.boolean(),
            result: z.boolean(),
            format: z.enum(['json', 'text']),
        })
        .strict()
        .parse(body);
    if (!input.answers && !input.result)
        throw new ServiceError('VALIDATION', 'Choose something to export.');
    const data = {
        demo,
        sample: record.summary.sample,
        sampleEdited: record.summary.sampleEdited,
        weekStart: record.summary.weekStart,
        weekEnd: record.summary.weekEnd,
        ...(input.answers
            ? { answers: record.answers.map(presentAnswer), note: record.note }
            : {}),
        ...(input.result
            ? { result: exportedResult(record.summary.result) }
            : {}),
    };
    reply.header(
        'Content-Disposition',
        'attachment; filename="miru-' +
            record.summary.weekStart +
            (input.format === 'json' ? '.json"' : '.txt"'),
    );
    return reply
        .type(
            input.format === 'json'
                ? 'application/json; charset=utf-8'
                : 'text/plain; charset=utf-8',
        )
        .send(
            input.format === 'json'
                ? JSON.stringify(data, null, 4)
                : exportText(data),
        );
}

function exportedResult(result: z.infer<typeof ResultSchema>) {
    result = presentResult(result);
    return {
        status: result.status,
        code: result.code,
        contextCode: result.contextCode,
        weeklyCode: result.weeklyCode,
        contextDimensions: result.contextDimensions,
        name: result.name,
        description: result.description,
        dimensions: result.dimensions,
        categories: result.categories,
        build: {
            variant: result.body.variant,
            source: result.body.source,
            ageMethod: result.body.ageMethod,
        },
        releaseId: result.releaseId,
        versions: result.versions,
        disclosure: result.disclosure,
    };
}
function exportText(value: {
    demo: boolean;
    sample: boolean;
    sampleEdited: boolean;
    weekStart: string;
    weekEnd: string;
    answers?: StoredReflection['answers'];
    note?: string;
    result?: ReturnType<typeof exportedResult>;
}) {
    const lines = [
        value.demo ? 'Miru demo check-in' : 'Miru weekly check-in',
        `${value.weekStart} to ${value.weekEnd}`,
        ...(value.sample
            ? [value.sampleEdited ? 'Edited sample week' : 'Sample week']
            : []),
    ];
    if (value.answers)
        lines.push(
            '',
            ...value.answers.flatMap((answer) => [
                answer.question,
                answer.choice,
                '',
            ]),
            'Note',
            value.note || '',
        );
    if (value.result)
        lines.push(
            '',
            `${value.result.name}${value.result.code ? ` (${value.result.code})` : ''}`,
            value.result.description,
            ...(value.result.contextCode
                ? [
                      `Weekly code: ${value.result.weeklyCode || 'Form unresolved'}; context: ${value.result.contextCode}`,
                  ]
                : ['Context not recorded']),
            ...value.result.contextDimensions.map(
                (d) =>
                    `${d.label}: ${d.letter || '?'} | ${d.meaning || 'Unresolved'} (${d.answered}/${d.total})`,
            ),
            ...value.result.dimensions.map(
                (d) =>
                    `${d.label}: ${d.percentage === null ? 'Unresolved' : `${d.percentage.toFixed(1)} points`} (${d.answered}/${d.total})`,
            ),
            `Build: ${value.result.build.variant} (${value.result.build.source})`,
            `Release: ${value.result.releaseId}`,
            value.result.disclosure,
        );
    return lines.join('\n') + '\n';
}
