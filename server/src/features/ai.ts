import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Readable } from 'node:stream';
import { z } from 'zod';
import { AiTargetSchema, type AiTarget } from '../../../shared/contracts.ts';
import {
    BLOCKED_REPLY,
    blockedPatternCategory,
    buildChatPrompt,
    buildPayload,
    buildSystemPrompt,
    buildUserMessage,
    CHAT_FALLBACK_REPLY,
    CHAT_MAX_TOKENS,
    CHAT_UNAVAILABLE_REPLY,
    CRISIS_REPLY,
    MAX_CHAT_REPLY_CHARS,
    normalizeUserText,
    sanitizeAssistantTurn,
    splitIntoChunks,
    STATIC_SUGGESTIONS,
    SUGGESTION_RESPONSE_SCHEMA,
    SUPPORT_REPLY,
    validateChatReply,
    validateResponse,
    validateTranscript,
    validateUserText,
    type ChatOutcome,
    type SuggestionOutcome,
} from '../ai.ts';
import { publicForm } from '../assessment.ts';
import { sharedRelease } from '../config.ts';
import { resolveSignedInCaller, type ResolvedCaller } from '../auth/resolve.ts';
import { today } from '../dates.ts';
import { ServiceError } from '../errors.ts';
import { personaFor } from '../mimu-context.ts';
import { isMinorFromProfile } from '../store/supabase.ts';
import {
    resolveCheckinForCaller,
    resolveDemoUserId,
    type ServerContext,
} from './context.ts';

export function registerAiRoutes(app: FastifyInstance, ctx: ServerContext) {
    const resolveMinorLikely = async (
        caller: ResolvedCaller,
    ): Promise<boolean> => {
        if (ctx.resolveMinorLikelyOverride)
            return ctx.resolveMinorLikelyOverride(caller);
        if (caller.kind === 'demo') {
            const snapshot = ctx.store.snapshot();
            const account = snapshot.owners[caller.userId];
            const profile = account
                ? snapshot.profiles[account.profileId]
                : null;
            return isMinorFromProfile(profile, ctx.now());
        }
        const profile = await ctx.liveStore.readProfile(
            caller.userId,
            caller.token,
        );
        return isMinorFromProfile(profile, ctx.now());
    };

    const catalogFormFor = async (formCode: string, releaseId?: string) => {
        const { code } = personaFor(formCode);
        const config = releaseId
            ? await ctx.release(releaseId)
            : sharedRelease(await ctx.target());
        const questionCount = config.questions.questions.length;
        if (!code) return { questionCount };
        const form = publicForm(config, code);
        return form
            ? {
                  formName: form.name,
                  formDescription: form.description,
                  questionCount,
              }
            : { questionCount };
    };

    const questionCountFor = async (releaseId?: string): Promise<number> => {
        try {
            const config = releaseId
                ? await ctx.release(releaseId)
                : sharedRelease(await ctx.target());
            return config.questions.questions.length;
        } catch {
            const active = sharedRelease(await ctx.target());
            return active.questions.questions.length;
        }
    };

    const isEntryCurrent = (
        entryDate: string,
        timeZone?: string | null,
    ): boolean => {
        const currentDay = today(ctx.now(), timeZone);
        return entryDate === currentDay;
    };

    const resolveAiTarget = async (
        caller: ResolvedCaller,
        request: FastifyRequest,
        target: AiTarget,
    ) => {
        if (target.kind === 'reflection') {
            if (caller.kind === 'demo') {
                const record = ctx.store.snapshot().reflections[target.id];
                if (!record)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That saved check-in was not found.',
                    );
                if (record.ownerId !== caller.userId)
                    throw new ServiceError(
                        'FORBIDDEN',
                        'This check-in belongs to another account.',
                    );
                const years = record.summary.result.body.ageAtMeasurementYears;
                const snapshotMinor = years === null || years < 18;
                const minorLikely = record.summary.sample
                    ? snapshotMinor || (await resolveMinorLikely(caller))
                    : snapshotMinor;
                return {
                    reflection: record.summary,
                    formName: record.summary.result.name,
                    formDescription: record.summary.result.description,
                    minorLikely,
                    isCurrentEntry: isEntryCurrent(
                        record.summary.entryDate,
                        ctx.store.snapshot().owners[caller.userId]?.preferences
                            .timeZone,
                    ),
                    questionCount: await questionCountFor(
                        record.summary.result.releaseId,
                    ),
                };
            }
            const found = await ctx.liveStore.readReflection(
                target.id,
                caller.userId,
                caller.token,
            );
            if (!found)
                throw new ServiceError(
                    'NOT_FOUND',
                    'That saved check-in was not found.',
                );
            const liveSettings =
                typeof ctx.liveStore.readSettings === 'function'
                    ? await ctx.liveStore.readSettings(
                          caller.userId,
                          caller.token,
                      )
                    : null;
            const years = found.result.body.ageAtMeasurementYears;
            const snapshotMinor = years === null || years < 18;
            const minorLikely = found.sample
                ? snapshotMinor || (await resolveMinorLikely(caller))
                : snapshotMinor;
            return {
                reflection: found,
                formName: found.result.name,
                formDescription: found.result.description,
                minorLikely,
                isCurrentEntry: isEntryCurrent(
                    found.entryDate,
                    liveSettings?.timeZone,
                ),
                questionCount: await questionCountFor(found.result.releaseId),
            };
        }
        const { record } = await resolveCheckinForCaller(
            ctx,
            request,
            target.checkinId,
            caller.kind === 'live'
                ? { userId: caller.userId, token: caller.token }
                : null,
        );
        if (caller.kind === 'demo' && record.ownerId !== caller.userId) {
            throw new ServiceError(
                'FORBIDDEN',
                'This check-in belongs to another demo session.',
            );
        }
        const preview = Object.values(record.submissions).find(
            (s) => s.preview.summary.id === target.previewId,
        )?.preview;
        if (!preview)
            throw new ServiceError(
                'NOT_FOUND',
                'That unsaved result is no longer available.',
            );
        const minorLikely = await resolveMinorLikely(caller);
        const previewTz =
            caller.kind === 'live'
                ? (
                      await ctx.liveStore.readSettings(
                          caller.userId,
                          caller.token,
                      )
                  )?.timeZone
                : ctx.store.snapshot().owners[caller.userId]?.preferences
                      .timeZone;
        const code =
            preview.summary.result.code ||
            preview.summary.result.weeklyCode ||
            'Partial';
        const catalog = await catalogFormFor(code, record.releaseId);
        return {
            reflection: preview.summary,
            formName: catalog.formName,
            formDescription: catalog.formDescription,
            minorLikely,
            isCurrentEntry: isEntryCurrent(
                preview.summary.entryDate,
                previewTz,
            ),
            questionCount: catalog.questionCount,
        };
    };

    const suggestionCache = new Map<string, SuggestionOutcome>();
    const inFlightSuggestions = new Map<string, Promise<SuggestionOutcome>>();

    app.post('/api/v1/ai/suggestions', async (request) => {
        const caller = await resolveSignedInCaller(request, {
            mode: ctx.mode,
            verifyToken: ctx.verifyToken,
            resolveDemoUserId: (req) => resolveDemoUserId(ctx, req),
        });
        if (!caller)
            throw new ServiceError(
                'UNAUTHENTICATED',
                'Sign in to get suggestions.',
            );
        const parsed = z
            .object({ target: AiTargetSchema })
            .strict()
            .safeParse(request.body);
        if (!parsed.success)
            throw new ServiceError(
                'VALIDATION',
                'The suggestion request was not valid.',
            );
        const resolvedTarget = await resolveAiTarget(
            caller,
            request,
            parsed.data.target,
        );
        const minorFlag = resolvedTarget.minorLikely ? '1' : '0';
        const dayFlag = resolvedTarget.isCurrentEntry ? '1' : '0';
        const cacheKey =
            parsed.data.target.kind === 'reflection'
                ? `${caller.userId}:reflection:${parsed.data.target.id}:r${resolvedTarget.reflection.revision}:m${minorFlag}:d${dayFlag}`
                : `${caller.userId}:preview:${parsed.data.target.checkinId}:${parsed.data.target.previewId}:m${minorFlag}:d${dayFlag}`;
        const cached = suggestionCache.get(cacheKey);
        if (cached) return cached;
        const pending = inFlightSuggestions.get(cacheKey);
        if (pending) return pending;

        if (
            !ctx.rateLimiters.allowUser(caller.userId) ||
            !ctx.rateLimiters.allowIp(request.ip)
        )
            throw new ServiceError(
                'RATE_LIMITED',
                'Too many suggestions. Try again later.',
            );
        if (!ctx.aiProvider)
            return {
                status: 'fallback',
                reason: 'unavailable',
                ...STATIC_SUGGESTIONS,
            };

        const task = (async (): Promise<SuggestionOutcome> => {
            try {
                const payload = {
                    ...buildPayload(resolvedTarget.reflection),
                    minorLikely: resolvedTarget.minorLikely,
                    isCurrentEntry: resolvedTarget.isCurrentEntry,
                };
                const resolved = personaFor(payload.formCode);
                const raw = await ctx.aiProvider!({
                    system: buildSystemPrompt(
                        resolvedTarget.minorLikely,
                        resolved.persona,
                        resolved.state,
                        {
                            formName: resolvedTarget.formName,
                            formDescription: resolvedTarget.formDescription,
                            isCurrentEntry: resolvedTarget.isCurrentEntry,
                        },
                    ),
                    user: buildUserMessage(payload),
                    maxTokens: 550,
                    responseSchema: SUGGESTION_RESPONSE_SCHEMA,
                    minorLikely: resolvedTarget.minorLikely,
                });
                const outcome = validateResponse(raw);
                if (outcome.status === 'fallback') {
                    const category = blockedPatternCategory(raw);
                    console.warn(
                        JSON.stringify({
                            event: 'ai_suggestions_fallback',
                            reason: category
                                ? `blocked_pattern:${category}`
                                : 'invalid_response',
                            formCode: resolved.code ?? resolved.state,
                        }),
                    );
                } else {
                    if (suggestionCache.size >= 500) {
                        const oldest = suggestionCache.keys().next().value;
                        if (oldest) suggestionCache.delete(oldest);
                    }
                    suggestionCache.set(cacheKey, outcome);
                }
                return outcome;
            } catch (error) {
                console.warn(
                    'Miru AI suggestions error:',
                    error instanceof Error ? error.message : 'unknown',
                );
                return {
                    status: 'fallback',
                    reason: 'error',
                    ...STATIC_SUGGESTIONS,
                };
            } finally {
                inFlightSuggestions.delete(cacheKey);
            }
        })();
        inFlightSuggestions.set(cacheKey, task);
        return task;
    });

    app.post('/api/v1/ai/chat', async (request, reply) => {
        const caller = await resolveSignedInCaller(request, {
            mode: ctx.mode,
            verifyToken: ctx.verifyToken,
            resolveDemoUserId: (req) => resolveDemoUserId(ctx, req),
        });
        if (!caller)
            throw new ServiceError(
                'UNAUTHENTICATED',
                'Sign in to chat about this result.',
            );
        const body = request.body as Record<string, unknown> | undefined;
        const target = body ? AiTargetSchema.safeParse(body.target) : null;
        const turns = body ? validateTranscript(body.turns) : null;
        if (!target?.success || !turns)
            throw new ServiceError(
                'VALIDATION',
                'The chat request was not valid.',
            );
        const guard = validateUserText(turns.at(-1)!.text);
        if (
            guard.kind !== 'crisis' &&
            (!ctx.rateLimiters.allowChatUser(caller.userId) ||
                !ctx.rateLimiters.allowChatIp(request.ip))
        )
            throw new ServiceError(
                'RATE_LIMITED',
                'Too many messages. Try again later.',
            );
        const resolvedTarget = await resolveAiTarget(
            caller,
            request,
            target.data,
        );

        const outcome: ChatOutcome = await (async () => {
            if (guard.kind === 'crisis')
                return {
                    status: 'fallback',
                    reason: 'crisis',
                    text: CRISIS_REPLY,
                };
            if (guard.kind === 'support')
                return {
                    status: 'fallback',
                    reason: 'support',
                    text: SUPPORT_REPLY,
                };
            if (guard.kind === 'blocked')
                return {
                    status: 'fallback',
                    reason: 'blocked',
                    text: BLOCKED_REPLY,
                };
            if (!ctx.aiProvider)
                return {
                    status: 'fallback',
                    reason: 'unavailable',
                    text: CHAT_UNAVAILABLE_REPLY,
                };
            try {
                const safeTurns = turns.map((turn, index) => {
                    if (turn.role === 'assistant') {
                        return {
                            role: turn.role,
                            text: sanitizeAssistantTurn(turn.text),
                        };
                    }
                    if (index === turns.length - 1) {
                        return {
                            role: turn.role,
                            text: normalizeUserText(turn.text),
                        };
                    }
                    return validateUserText(turn.text).kind === 'ok'
                        ? {
                              role: turn.role,
                              text: normalizeUserText(turn.text),
                          }
                        : {
                              role: turn.role,
                              text: '[a sensitive question handled earlier]',
                          };
                });
                const payload = {
                    ...buildPayload(resolvedTarget.reflection),
                    minorLikely: resolvedTarget.minorLikely,
                    isCurrentEntry: resolvedTarget.isCurrentEntry,
                };
                const prompt = buildChatPrompt(payload, safeTurns, {
                    formName: resolvedTarget.formName,
                    formDescription: resolvedTarget.formDescription,
                    mode: ctx.mode,
                    questionCount: resolvedTarget.questionCount,
                });
                const raw = await ctx.aiProvider({
                    system: prompt.system,
                    user: prompt.user,
                    messages: prompt.messages,
                    maxTokens: CHAT_MAX_TOKENS,
                    responseMimeType: 'text/plain',
                    minorLikely: resolvedTarget.minorLikely,
                });
                const text = validateChatReply(raw);
                if (!text) {
                    const trimmed = raw.trim();
                    const category = blockedPatternCategory(trimmed);
                    const why = !trimmed
                        ? 'empty'
                        : trimmed.length > MAX_CHAT_REPLY_CHARS
                          ? 'too_long'
                          : category
                            ? `blocked_pattern:${category}`
                            : 'invalid_format';
                    console.warn(
                        JSON.stringify({
                            event: 'ai_chat_fallback',
                            reason: why,
                            formCode: payload.formCode,
                        }),
                    );
                }
                return text
                    ? { status: 'ok', text }
                    : {
                          status: 'fallback',
                          reason: 'error',
                          text: CHAT_FALLBACK_REPLY,
                      };
            } catch (error) {
                console.warn(
                    'Miru AI chat error:',
                    error instanceof Error ? error.message : 'unknown',
                );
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
}
