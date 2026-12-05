import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
    DraftInputSchema,
    emptyProfile,
    SampleReplacementSchema,
    SubmitInputSchema,
    type Outfit,
    type Reflection,
} from '../../../shared/contracts.ts';
import {
    answerRows,
    calculate,
    publicForm,
    validateAnswers,
} from '../assessment.ts';
import { sha256 } from '../config.ts';
import { completedYears, today } from '../dates.ts';
import { ServiceError } from '../errors.ts';
import type { Release, ReleaseTarget } from '../model.ts';
import { type CheckinRecord, type StoredReflection } from '../store/types.ts';
import {
    actor,
    answersDto,
    localCheckin,
    localReflection,
    owner,
    reflectionDto,
    resolveBrowserOwnerId,
    resolveCheckinForCaller,
    resolveLiveBearer,
    sendExport,
    sessionDto,
    type LiveCaller,
    type ServerContext,
} from './context.ts';
import { awardDemoBadges, awardLiveBadges } from './badges.ts';
import { awardDemoCheckin, awardLiveCheckin } from './wardrobe.ts';

const CHECKIN_TTL_MS = 86_400_000;
const PAST_ENTRY_LOCKED_MESSAGE =
    'Past entries are locked and can only be deleted.';
const MIDNIGHT_RETAKE_LOCKED_MESSAGE =
    'Because it is now a new day, edits to a past entry can no longer be saved. Past entries are locked and can only be deleted.';

export async function resolveCallerTimeZone(
    ctx: ServerContext,
    request: FastifyRequest,
    liveCaller: LiveCaller | null,
): Promise<string | null> {
    if (liveCaller) {
        const settings = await ctx.liveStore.readSettings(
            liveCaller.userId,
            liveCaller.token,
        );
        return settings?.timeZone ?? null;
    }
    const token = ctx.requestBrowser.get(request);
    if (!token) return null;
    const state = ctx.store.snapshot();
    const session = state.browserSessions[token];
    if (!session || session.expiresAt <= ctx.now().getTime()) return null;
    const ownerRecord = state.owners[session.ownerId];
    return ownerRecord?.preferences.timeZone ?? session.timeZone ?? null;
}

function resolveNewRelease(
    target: ReleaseTarget,
    dateOfBirth: string | null,
    ageYears: number | undefined,
    now: Date,
    timeZone: string | null,
): Release {
    if (target.kind === 'single') return target.release;
    const resolvedAge = dateOfBirth
        ? completedYears(dateOfBirth, today(now, timeZone))
        : ageYears;
    if (resolvedAge === undefined) {
        throw new ServiceError(
            'VALIDATION',
            'Enter your age in years to start your check-in.',
            { ageYears: 'Enter your age in years (13 or older).' },
            undefined,
            true,
        );
    }
    if (resolvedAge < 13) {
        throw new ServiceError(
            'VALIDATION',
            'Miru check-ins are currently designed for ages 13 and up.',
            {
                ageYears:
                    'Miru check-ins are currently designed for ages 13 and up.',
            },
        );
    }
    return resolvedAge <= 17 ? target.pediatric : target.adult;
}

export function registerCheckinRoutes(
    app: FastifyInstance,
    ctx: ServerContext,
) {
    app.post('/api/v1/checkins', async (request) => {
        const input = z
            .object({
                entryDate: z
                    .string()
                    .regex(/^\d{4}-\d{2}-\d{2}$/)
                    .optional(),
                retakeId: z.string().optional(),
                ageYears: z.number().int().min(1).max(120).optional(),
            })
            .strict()
            .parse(request.body || {});
        const liveCaller = await resolveLiveBearer(ctx, request);
        const liveOriginal =
            liveCaller && input.retakeId
                ? await ctx.liveStore.readStoredReflection(
                      input.retakeId,
                      liveCaller.userId,
                      liveCaller.token,
                  )
                : null;
        if (liveCaller && input.retakeId && !liveOriginal)
            throw new ServiceError(
                'NOT_FOUND',
                'That saved check-in was not found.',
            );
        const activeTarget = await ctx.target();

        // In live mode, signed-in drafts and previews are stored directly in
        // Supabase checkin_sessions rather than local server/.data/state.json.
        if (liveCaller && ctx.mode === 'live') {
            const timeZone = await resolveCallerTimeZone(
                ctx,
                request,
                liveCaller,
            );
            const localToday = today(ctx.now(), timeZone);
            if (input.entryDate && input.entryDate !== localToday)
                throw new ServiceError(
                    'VALIDATION',
                    'New check-ins can only be recorded for today.',
                );
            if (liveOriginal && liveOriginal.summary.entryDate !== localToday)
                throw new ServiceError(
                    'FORBIDDEN',
                    PAST_ENTRY_LOCKED_MESSAGE,
                    undefined,
                    undefined,
                    undefined,
                    { editLocked: true },
                );
            const entryDate = liveOriginal
                ? liveOriginal.summary.entryDate
                : localToday;
            if (!liveOriginal) {
                const duplicate = await ctx.liveStore.findReflectionByDate?.(
                    liveCaller.userId,
                    liveCaller.token,
                    entryDate,
                );
                if (duplicate) {
                    const {
                        id,
                        entryDate: duplicateDate,
                        revision,
                    } = duplicate;
                    throw new ServiceError(
                        'CONFLICT',
                        "Today already has an entry. You can update today's entry or view it on your dashboard.",
                        undefined,
                        { id, entryDate: duplicateDate, revision },
                    );
                }
            }
            const nowMs = ctx.now().getTime();
            await ctx.liveStore.pruneExpiredCheckins?.(
                liveCaller.userId,
                liveCaller.token,
                ctx.now().toISOString(),
            );
            const existing = await ctx.liveStore.findActiveCheckin(
                liveCaller.userId,
                liveCaller.token,
                {
                    entryDate,
                    retakeId: input.retakeId || null,
                    retakeRevision: liveOriginal?.summary.revision ?? null,
                    nowMs,
                },
            );
            if (existing) return sessionDto(ctx, existing);
            let releaseId: string;
            if (liveOriginal) {
                releaseId = liveOriginal.summary.result.releaseId;
            } else if (activeTarget.kind === 'single') {
                releaseId = activeTarget.release.manifest.releaseId;
            } else {
                const liveProfile = await ctx.liveStore.readProfile(
                    liveCaller.userId,
                    liveCaller.token,
                );
                releaseId = resolveNewRelease(
                    activeTarget,
                    liveProfile?.dateOfBirth ?? null,
                    input.ageYears,
                    ctx.now(),
                    timeZone,
                ).manifest.releaseId;
            }
            const record: CheckinRecord = {
                id: randomUUID(),
                ownerId: liveCaller.userId,
                liveUserId: liveCaller.userId,
                profileId: '',
                profileRevision:
                    liveOriginal?.summary.result.profileRevision ?? 0,
                releaseId,
                entryDate,
                revision: 0,
                answers: [],
                note: liveOriginal?.note || '',
                retakeId: input.retakeId || null,
                replacesId: null,
                retakeRevision: liveOriginal?.summary.revision ?? null,
                expiresAt: nowMs + CHECKIN_TTL_MS,
                submissions: {},
            };
            await ctx.release(record.releaseId);
            const persisted = await ctx.liveStore.saveCheckinSession(
                liveCaller.userId,
                liveCaller.token,
                record,
            );
            return sessionDto(ctx, persisted);
        }

        const liveTimeZone = liveCaller
            ? await resolveCallerTimeZone(ctx, request, liveCaller)
            : null;
        const result = await ctx.store.update(async (state) => {
            const browser = actor(ctx, state, request);
            const account = state.owners[browser.ownerId];
            const timeZone = liveCaller
                ? liveTimeZone
                : (account.preferences.timeZone ?? browser.timeZone ?? null);
            const localToday = today(ctx.now(), timeZone);
            if (input.entryDate && input.entryDate !== localToday)
                throw new ServiceError(
                    'VALIDATION',
                    'New check-ins can only be recorded for today.',
                );
            const original = liveCaller
                ? liveOriginal
                : input.retakeId
                  ? localReflection(ctx, state, request, input.retakeId)
                  : null;
            if (original && original.summary.entryDate !== localToday)
                throw new ServiceError(
                    'FORBIDDEN',
                    PAST_ENTRY_LOCKED_MESSAGE,
                    undefined,
                    undefined,
                    undefined,
                    { editLocked: true },
                );
            const entryDate = original
                ? original.summary.entryDate
                : localToday;
            if (!original && !liveCaller) {
                const duplicate = Object.values(state.reflections).find(
                    (r) =>
                        r.ownerId === account.id &&
                        r.summary.entryDate === entryDate,
                );
                if (duplicate) {
                    const {
                        id,
                        entryDate: duplicateDate,
                        revision,
                    } = duplicate.summary;
                    throw new ServiceError(
                        'CONFLICT',
                        "Today already has an entry. You can update today's entry or view it on your dashboard.",
                        undefined,
                        { id, entryDate: duplicateDate, revision },
                    );
                }
            }
            const existing = Object.values(state.checkins).find(
                (c) =>
                    c.ownerId === account.id &&
                    c.liveUserId === (liveCaller?.userId ?? null) &&
                    c.entryDate === entryDate &&
                    c.retakeId === (input.retakeId || null) &&
                    c.retakeRevision === (original?.summary.revision ?? null) &&
                    c.profileId ===
                        (original?.profileId || account.profileId) &&
                    c.expiresAt > ctx.now().getTime() &&
                    Object.keys(c.submissions).length === 0,
            );
            if (existing) return existing;
            const profile = state.profiles[account.profileId];
            const releaseId = original
                ? original.summary.result.releaseId
                : resolveNewRelease(
                      activeTarget,
                      profile?.dateOfBirth ?? null,
                      input.ageYears,
                      ctx.now(),
                      timeZone,
                  ).manifest.releaseId;
            const id = randomUUID();
            const record: CheckinRecord = {
                id,
                ownerId: account.id,
                liveUserId: liveCaller?.userId ?? null,
                profileId: original?.profileId || account.profileId,
                profileRevision:
                    original?.summary.result.profileRevision ??
                    account.profileRevision,
                releaseId,
                entryDate,
                revision: 0,
                answers: [],
                note: original?.note || '',
                retakeId: input.retakeId || null,
                replacesId: null,
                retakeRevision: original?.summary.revision ?? null,
                expiresAt: ctx.now().getTime() + CHECKIN_TTL_MS,
                submissions: {},
            };
            await ctx.release(record.releaseId);
            state.checkins[id] = record;
            return record;
        });
        return sessionDto(ctx, result);
    });

    app.post<{ Params: { id: string } }>(
        '/api/v1/checkins/:id/profile',
        async (request) => {
            const input = z
                .object({ expectedRevision: z.number().int() })
                .strict()
                .parse(request.body);
            const liveCaller = await resolveLiveBearer(ctx, request);
            if (liveCaller && ctx.mode === 'live') {
                const { record: original } = await resolveCheckinForCaller(
                    ctx,
                    request,
                    request.params.id,
                    liveCaller,
                );
                if (original.retakeId) return sessionDto(ctx, original);
                if (original.revision !== input.expectedRevision)
                    throw new ServiceError(
                        'CONFLICT',
                        'This draft changed. Reload it before applying your profile.',
                    );
                const next: CheckinRecord = {
                    ...structuredClone(original),
                    id: randomUUID(),
                    ownerId: liveCaller.userId,
                    liveUserId: liveCaller.userId,
                    replacesId: original.id,
                    revision: 0,
                    submissions: {},
                    expiresAt: ctx.now().getTime() + CHECKIN_TTL_MS,
                };
                const persisted = await ctx.liveStore.saveCheckinSession(
                    liveCaller.userId,
                    liveCaller.token,
                    next,
                );
                return sessionDto(ctx, persisted);
            }
            const record = await ctx.store.update((state) => {
                const original = localCheckin(
                    ctx,
                    state,
                    request,
                    request.params.id,
                );
                const account = owner(ctx, state, request);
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
                    );
                if (original.profileId === account.profileId) return original;
                const previous = Object.values(state.checkins).find(
                    (c) =>
                        c.replacesId === original.id &&
                        c.ownerId === account.id &&
                        c.profileId === account.profileId &&
                        c.expiresAt > ctx.now().getTime(),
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
                    expiresAt: ctx.now().getTime() + CHECKIN_TTL_MS,
                };
                state.checkins[next.id] = next;
                return next;
            });
            return sessionDto(ctx, record);
        },
    );

    app.get<{ Params: { id: string } }>(
        '/api/v1/checkins/:id',
        async (request) => {
            const liveCaller = await resolveLiveBearer(ctx, request);
            const { record } = await resolveCheckinForCaller(
                ctx,
                request,
                request.params.id,
                liveCaller,
            );
            return sessionDto(ctx, record);
        },
    );

    app.put<{ Params: { id: string } }>(
        '/api/v1/checkins/:id/draft',
        async (request) => {
            const input = DraftInputSchema.parse(request.body);
            const liveCaller = await resolveLiveBearer(ctx, request);
            const { record: current, source } = await resolveCheckinForCaller(
                ctx,
                request,
                request.params.id,
                liveCaller,
            );
            const timeZone = await resolveCallerTimeZone(
                ctx,
                request,
                liveCaller,
            );
            const localToday = today(ctx.now(), timeZone);
            if (current.retakeId !== null && current.entryDate !== localToday)
                throw new ServiceError(
                    'FORBIDDEN',
                    MIDNIGHT_RETAKE_LOCKED_MESSAGE,
                    undefined,
                    undefined,
                    undefined,
                    { editLocked: true },
                );
            const config = await ctx.release(current.releaseId);
            validateAnswers(config, input.answers);
            if (source === 'live' && liveCaller) {
                if (current.revision !== input.expectedRevision)
                    throw new ServiceError(
                        'CONFLICT',
                        'This draft changed. Reload the draft before retrying.',
                    );
                const updated: CheckinRecord = {
                    ...current,
                    answers: input.answers,
                    note: input.note,
                    revision: current.revision + 1,
                };
                const persisted = await ctx.liveStore.saveCheckinSession(
                    liveCaller.userId,
                    liveCaller.token,
                    updated,
                );
                return sessionDto(ctx, persisted);
            }
            const record = await ctx.store.update((state) => {
                const record = liveCaller
                    ? state.checkins[request.params.id]
                    : localCheckin(ctx, state, request, request.params.id);
                if (!record)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That check-in is no longer available.',
                    );
                if (liveCaller) {
                    if (record.expiresAt <= ctx.now().getTime())
                        throw new ServiceError(
                            'UNAUTHENTICATED',
                            'This draft expired. Start another check-in.',
                        );
                    if (record.liveUserId !== null) {
                        if (record.liveUserId !== liveCaller.userId)
                            throw new ServiceError(
                                'FORBIDDEN',
                                'This check-in belongs to another account.',
                            );
                    } else if (
                        record.ownerId !== resolveBrowserOwnerId(ctx, request)
                    ) {
                        throw new ServiceError(
                            'FORBIDDEN',
                            'This check-in belongs to another session.',
                        );
                    }
                }
                if (record.retakeId !== null && record.entryDate !== localToday)
                    throw new ServiceError(
                        'FORBIDDEN',
                        MIDNIGHT_RETAKE_LOCKED_MESSAGE,
                        undefined,
                        undefined,
                        undefined,
                        { editLocked: true },
                    );
                if (record.revision !== input.expectedRevision)
                    throw new ServiceError(
                        'CONFLICT',
                        'This draft changed. Reload the draft before retrying.',
                    );
                record.answers = input.answers;
                record.note = input.note;
                record.revision++;
                return record;
            });
            return sessionDto(ctx, record);
        },
    );

    app.post<{ Params: { id: string } }>(
        '/api/v1/checkins/:id/submit',
        async (request) => {
            const input = SubmitInputSchema.parse(request.body);
            const liveCaller = await resolveLiveBearer(ctx, request);
            const { record: current, source } = await resolveCheckinForCaller(
                ctx,
                request,
                request.params.id,
                liveCaller,
            );
            const timeZone = await resolveCallerTimeZone(
                ctx,
                request,
                liveCaller,
            );
            const localToday = today(ctx.now(), timeZone);
            if (current.retakeId !== null && current.entryDate !== localToday)
                throw new ServiceError(
                    'FORBIDDEN',
                    MIDNIGHT_RETAKE_LOCKED_MESSAGE,
                    undefined,
                    undefined,
                    undefined,
                    { editLocked: true },
                );
            const config = await ctx.release(current.releaseId);
            const liveProfile = liveCaller
                ? await ctx.liveStore.readProfile(
                      liveCaller.userId,
                      liveCaller.token,
                  )
                : null;
            const liveDefaultOutfit =
                liveCaller && !current.retakeId
                    ? ((await ctx.liveStore
                          .readWallet?.(liveCaller.userId, liveCaller.token)
                          .then((wallet) => wallet.defaultOutfit)
                          .catch(() => null)) ?? null)
                    : null;
            const fingerprint = sha256(
                JSON.stringify({ answers: input.answers, note: input.note }),
            );

            if (source === 'live' && liveCaller) {
                const cached = current.submissions[input.idempotencyKey];
                if (cached) {
                    if (cached.fingerprint !== fingerprint)
                        throw new ServiceError(
                            'CONFLICT',
                            'This submission key was already used for different answers.',
                        );
                    return {
                        previewId: cached.preview.summary.id,
                        reflection: reflectionDto(cached.preview.summary),
                    };
                }
                if (current.revision !== input.expectedRevision)
                    throw new ServiceError(
                        'CONFLICT',
                        'This draft changed. Reload it before submitting.',
                    );
                validateAnswers(config, input.answers, true);
                const originalReflection = current.retakeId
                    ? await ctx.liveStore.readReflection(
                          current.retakeId,
                          liveCaller.userId,
                          liveCaller.token,
                      )
                    : null;
                const calculated = calculate(
                    config,
                    input.answers,
                    liveProfile || emptyProfile,
                    current.profileRevision,
                );
                const originalVariant = originalReflection?.result.body.variant;
                const originalForm =
                    originalVariant && calculated.code
                        ? publicForm(config, calculated.code, originalVariant)
                        : null;
                const result = originalReflection
                    ? {
                          ...calculated,
                          body: originalReflection.result.body,
                          profileRevision:
                              originalReflection.result.profileRevision,
                          rig:
                              originalForm?.rig ??
                              (calculated.rig && {
                                  ...calculated.rig,
                                  build: originalReflection.result.body.variant,
                              }),
                      }
                    : calculated;
                const timestamp = ctx.now().toISOString();
                const preview: StoredReflection = {
                    ownerId: liveCaller.userId,
                    profileId: current.profileId,
                    summary: {
                        id: randomUUID(),
                        entryDate: current.entryDate,
                        createdAt: timestamp,
                        updatedAt: timestamp,
                        revision: 0,
                        sample: false,
                        sampleEdited: false,
                        result,
                        outfit: originalReflection
                            ? (originalReflection.outfit ?? null)
                            : liveDefaultOutfit,
                    },
                    selections: input.answers,
                    answers: answerRows(config, input.answers),
                    note: input.note,
                };
                const updated: CheckinRecord = {
                    ...current,
                    answers: input.answers,
                    note: input.note,
                    submissions: {
                        ...current.submissions,
                        [input.idempotencyKey]: { fingerprint, preview },
                    },
                };
                await ctx.liveStore.saveCheckinSession(
                    liveCaller.userId,
                    liveCaller.token,
                    updated,
                );
                return {
                    previewId: preview.summary.id,
                    reflection: reflectionDto(preview.summary),
                };
            }

            const preview = await ctx.store.update((state) => {
                const record = liveCaller
                    ? state.checkins[request.params.id]
                    : localCheckin(ctx, state, request, request.params.id);
                if (!record)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That check-in is no longer available.',
                    );
                if (liveCaller) {
                    if (record.expiresAt <= ctx.now().getTime())
                        throw new ServiceError(
                            'UNAUTHENTICATED',
                            'This draft expired. Start another check-in.',
                        );
                    if (record.liveUserId !== null) {
                        if (record.liveUserId !== liveCaller.userId)
                            throw new ServiceError(
                                'FORBIDDEN',
                                'This check-in belongs to another account.',
                            );
                    } else if (
                        record.ownerId !== resolveBrowserOwnerId(ctx, request)
                    ) {
                        throw new ServiceError(
                            'FORBIDDEN',
                            'This check-in belongs to another session.',
                        );
                    } else {
                        record.liveUserId = liveCaller.userId;
                    }
                }
                if (record.retakeId !== null && record.entryDate !== localToday)
                    throw new ServiceError(
                        'FORBIDDEN',
                        MIDNIGHT_RETAKE_LOCKED_MESSAGE,
                        undefined,
                        undefined,
                        undefined,
                        { editLocked: true },
                    );
                const cached = record.submissions[input.idempotencyKey];
                if (cached) {
                    if (cached.fingerprint !== fingerprint)
                        throw new ServiceError(
                            'CONFLICT',
                            'This submission key was already used for different answers.',
                        );
                    return cached.preview;
                }
                if (record.revision !== input.expectedRevision)
                    throw new ServiceError(
                        'CONFLICT',
                        'This draft changed. Reload it before submitting.',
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
                const timestamp = ctx.now().toISOString();
                const originalRecord = record.retakeId
                    ? state.reflections[record.retakeId]
                    : undefined;
                const token = ctx.requestBrowser.get(request);
                const demoSignedIn = Boolean(
                    token && state.browserSessions[token]?.signedIn,
                );
                const previewOutfit = originalRecord
                    ? (originalRecord.summary.outfit ?? null)
                    : liveCaller
                      ? liveDefaultOutfit
                      : demoSignedIn
                        ? (state.owners[record.ownerId]?.defaultOutfit ?? null)
                        : null;
                const preview: StoredReflection = {
                    ownerId: record.ownerId,
                    profileId: record.profileId,
                    summary: {
                        id: randomUUID(),
                        entryDate: record.entryDate,
                        createdAt: timestamp,
                        updatedAt: timestamp,
                        revision: 0,
                        sample: !!originalRecord?.summary.sample,
                        sampleEdited: !!originalRecord?.summary.sample,
                        result,
                        outfit: previewOutfit,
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
            const liveCaller = await resolveLiveBearer(ctx, request);
            const { record } = await resolveCheckinForCaller(
                ctx,
                request,
                request.params.id,
                liveCaller,
            );
            const preview = Object.values(record.submissions).find(
                (item) => item.preview.summary.id === request.params.previewId,
            )?.preview;
            if (!preview)
                throw new ServiceError(
                    'NOT_FOUND',
                    'That unsaved result is no longer available.',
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
            const liveCaller = await resolveLiveBearer(ctx, request);
            const { record } = await resolveCheckinForCaller(
                ctx,
                request,
                request.params.id,
                liveCaller,
            );
            const preview = Object.values(record.submissions).find(
                (item) => item.preview.summary.id === request.params.previewId,
            )?.preview;
            if (!preview)
                throw new ServiceError(
                    'NOT_FOUND',
                    'That unsaved result is no longer available.',
                );
            return answersDto(ctx, preview);
        },
    );

    app.post<{ Params: { id: string; previewId: string } }>(
        '/api/v1/checkins/:id/previews/:previewId/export',
        async (request, reply) => {
            const liveCaller = await resolveLiveBearer(ctx, request);
            const { record } = await resolveCheckinForCaller(
                ctx,
                request,
                request.params.id,
                liveCaller,
            );
            const preview = Object.values(record.submissions).find(
                (s) => s.preview.summary.id === request.params.previewId,
            )?.preview;
            if (!preview)
                throw new ServiceError(
                    'NOT_FOUND',
                    'That unsaved result is no longer available.',
                );
            return sendExport(
                preview,
                request.body,
                reply,
                ctx.mode === 'demo',
            );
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
                    rolloverAction: z
                        .enum(['save-for-today', 'update-today'])
                        .optional(),
                    expectedTargetRevision: z
                        .number()
                        .int()
                        .positive()
                        .optional(),
                })
                .strict()
                .parse(request.body);
            const liveCaller = await resolveLiveBearer(ctx, request);
            if (liveCaller) {
                const { record, source } = await resolveCheckinForCaller(
                    ctx,
                    request,
                    request.params.id,
                    liveCaller,
                );
                const submitted = Object.values(record.submissions).find(
                    (s) => s.preview.summary.id === input.previewId,
                )?.preview;
                if (!submitted)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'Calculate this check-in before saving it.',
                    );
                const timeZone = await resolveCallerTimeZone(
                    ctx,
                    request,
                    liveCaller,
                );
                const localToday = today(ctx.now(), timeZone);
                if (record.retakeId !== null && record.entryDate !== localToday)
                    throw new ServiceError(
                        'FORBIDDEN',
                        MIDNIGHT_RETAKE_LOCKED_MESSAGE,
                        undefined,
                        undefined,
                        undefined,
                        { editLocked: true },
                    );
                const toSave = structuredClone(submitted);
                let saveOptions:
                    | { targetId?: string; expectedRevision?: number }
                    | undefined;
                let preservedOutfit: { set: boolean; value: Outfit | null } = {
                    set: false,
                    value: null,
                };
                const buildRolloverMeta = (existing: Reflection | null) => ({
                    midnightRollover: {
                        targetDate: localToday,
                        ...(existing
                            ? {
                                  existingEntry: {
                                      id: existing.id,
                                      entryDate: existing.entryDate,
                                      revision: existing.revision,
                                  },
                              }
                            : {}),
                    },
                });
                const crossedMidnight =
                    record.retakeId === null && record.entryDate !== localToday;
                if (crossedMidnight) {
                    const existingToday =
                        (await ctx.liveStore.findReflectionByDate?.(
                            liveCaller.userId,
                            liveCaller.token,
                            localToday,
                        )) ?? null;
                    const rolloverMeta = buildRolloverMeta(existingToday);
                    if (!input.rolloverAction)
                        throw new ServiceError(
                            'CONFLICT',
                            existingToday
                                ? `It is now ${localToday}, which already has a saved entry. Choose whether to update today's entry or discard this draft.`
                                : `It is now ${localToday}. Confirm to save this draft as today's entry.`,
                            undefined,
                            undefined,
                            undefined,
                            rolloverMeta,
                        );
                    if (input.rolloverAction === 'save-for-today') {
                        if (existingToday)
                            throw new ServiceError(
                                'CONFLICT',
                                `It is now ${localToday}, which already has a saved entry. Choose whether to update today's entry or discard this draft.`,
                                undefined,
                                undefined,
                                undefined,
                                rolloverMeta,
                            );
                        toSave.summary.entryDate = localToday;
                    } else {
                        if (!existingToday)
                            throw new ServiceError(
                                'CONFLICT',
                                `Today (${localToday}) no longer has a saved entry. Confirm to save this draft for today.`,
                                undefined,
                                undefined,
                                undefined,
                                rolloverMeta,
                            );
                        if (
                            input.expectedTargetRevision === undefined ||
                            existingToday.revision !==
                                input.expectedTargetRevision
                        )
                            throw new ServiceError(
                                'CONFLICT',
                                "Today's entry was updated elsewhere. Review it before replacing.",
                                undefined,
                                undefined,
                                undefined,
                                rolloverMeta,
                            );
                        toSave.summary.id = existingToday.id;
                        toSave.summary.entryDate = localToday;
                        toSave.summary.createdAt = existingToday.createdAt;
                        toSave.summary.revision = existingToday.revision + 1;
                        preservedOutfit = {
                            set: true,
                            value: existingToday.outfit ?? null,
                        };
                        saveOptions = {
                            targetId: existingToday.id,
                            expectedRevision: existingToday.revision,
                        };
                    }
                } else if (record.retakeId) {
                    const existingRetake = await ctx.liveStore.readReflection(
                        record.retakeId,
                        liveCaller.userId,
                        liveCaller.token,
                    );
                    if (!existingRetake)
                        throw new ServiceError(
                            'CONFLICT',
                            'This saved entry was removed.',
                        );
                    if (
                        record.retakeRevision !== null &&
                        existingRetake.revision !== record.retakeRevision
                    )
                        throw new ServiceError(
                            'CONFLICT',
                            'This day was updated elsewhere. Its newer result is retained.',
                        );
                    toSave.summary.id = existingRetake.id;
                    toSave.summary.entryDate = existingRetake.entryDate;
                    toSave.summary.createdAt = existingRetake.createdAt;
                    toSave.summary.revision = existingRetake.revision + 1;
                    preservedOutfit = {
                        set: true,
                        value: existingRetake.outfit ?? null,
                    };
                    saveOptions = {
                        targetId: existingRetake.id,
                        expectedRevision: existingRetake.revision,
                    };
                } else {
                    const duplicate =
                        await ctx.liveStore.findReflectionByDate?.(
                            liveCaller.userId,
                            liveCaller.token,
                            record.entryDate,
                        );
                    if (duplicate)
                        throw new ServiceError(
                            'CONFLICT',
                            'Today already has a saved entry.',
                            undefined,
                            {
                                id: duplicate.id,
                                entryDate: duplicate.entryDate,
                                revision: duplicate.revision,
                            },
                        );
                }
                if (source === 'local' && record.liveUserId === null) {
                    await ctx.store.update((state) => {
                        const target = state.checkins[request.params.id];
                        if (target && target.liveUserId === null)
                            target.liveUserId = liveCaller.userId;
                    });
                }
                // Keep the day's existing outfit on retakes and rollover
                // updates; brand-new days start from the default outfit.
                toSave.summary.outfit = preservedOutfit.set
                    ? preservedOutfit.value
                    : ((await ctx.liveStore
                          .readWallet?.(liveCaller.userId, liveCaller.token)
                          .then((wallet) => wallet.defaultOutfit)
                          .catch(() => null)) ?? null);
                try {
                    const saved = await ctx.liveStore.saveCheckin(
                        liveCaller.userId,
                        toSave,
                        saveOptions,
                    );
                    await awardLiveCheckin(
                        ctx,
                        liveCaller,
                        saved.entryDate,
                        !saveOptions?.targetId,
                    );
                    await awardLiveBadges(ctx, liveCaller);
                    return reflectionDto(saved);
                } catch (reason) {
                    if (
                        reason instanceof ServiceError &&
                        reason.code === 'CONFLICT'
                    ) {
                        if (crossedMidnight) {
                            const latestToday =
                                (await ctx.liveStore.findReflectionByDate?.(
                                    liveCaller.userId,
                                    liveCaller.token,
                                    localToday,
                                )) ?? null;
                            throw new ServiceError(
                                'CONFLICT',
                                latestToday
                                    ? "Today's entry was updated elsewhere. Review it before replacing."
                                    : `Today (${localToday}) no longer has a saved entry. Confirm to save this draft for today.`,
                                undefined,
                                undefined,
                                undefined,
                                buildRolloverMeta(latestToday),
                            );
                        }
                        if (!record.retakeId) {
                            const duplicate =
                                await ctx.liveStore.findReflectionByDate?.(
                                    liveCaller.userId,
                                    liveCaller.token,
                                    record.entryDate,
                                );
                            if (duplicate)
                                throw new ServiceError(
                                    'CONFLICT',
                                    'Today already has a saved entry.',
                                    undefined,
                                    {
                                        id: duplicate.id,
                                        entryDate: duplicate.entryDate,
                                        revision: duplicate.revision,
                                    },
                                );
                        }
                    }
                    throw reason;
                }
            }
            if (ctx.mode === 'live')
                throw new ServiceError(
                    'UNAUTHENTICATED',
                    'Sign in to save your check-in.',
                );
            const saved = await ctx.store.update((state) => {
                const browser = actor(ctx, state, request, true);
                const account = state.owners[browser.ownerId];
                const record = localCheckin(
                    ctx,
                    state,
                    request,
                    request.params.id,
                );
                const submitted = Object.values(record.submissions).find(
                    (s) => s.preview.summary.id === input.previewId,
                )?.preview;
                if (!submitted)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'Calculate this check-in before saving it.',
                    );
                const timeZone =
                    account.preferences.timeZone ?? browser.timeZone ?? null;
                const localToday = today(ctx.now(), timeZone);
                if (record.retakeId !== null && record.entryDate !== localToday)
                    throw new ServiceError(
                        'FORBIDDEN',
                        MIDNIGHT_RETAKE_LOCKED_MESSAGE,
                        undefined,
                        undefined,
                        undefined,
                        { editLocked: true },
                    );
                const key = account.id + ':' + input.idempotencyKey;
                const fingerprint = sha256(
                    record.id +
                        ':' +
                        input.previewId +
                        ':' +
                        JSON.stringify(input.replaceSample || null) +
                        ':' +
                        JSON.stringify(input.rolloverAction || null) +
                        ':' +
                        JSON.stringify(input.expectedTargetRevision || null),
                );
                const cached = state.saveKeys[key];
                if (cached) {
                    if (cached.fingerprint !== fingerprint)
                        throw new ServiceError(
                            'CONFLICT',
                            'This save key was already used for another result.',
                        );
                    const existing = state.reflections[cached.reflectionId];
                    if (!existing)
                        throw new ServiceError(
                            'CONFLICT',
                            'This saved entry was removed.',
                        );
                    return existing.summary;
                }
                if (record.retakeId && input.replaceSample)
                    throw new ServiceError(
                        'VALIDATION',
                        'A retake cannot replace a different sample.',
                    );

                let targetEntryDate = record.entryDate;
                let rolloverTarget: StoredReflection | null = null;
                const crossedMidnight =
                    record.retakeId === null && record.entryDate !== localToday;
                if (crossedMidnight) {
                    if (input.replaceSample)
                        throw new ServiceError(
                            'VALIDATION',
                            'A draft from an earlier day cannot replace a sample directly.',
                        );
                    const existingToday =
                        Object.values(state.reflections).find(
                            (r) =>
                                r.ownerId === account.id &&
                                r.summary.entryDate === localToday,
                        ) ?? null;
                    const rolloverMeta = {
                        midnightRollover: {
                            targetDate: localToday,
                            ...(existingToday
                                ? {
                                      existingEntry: {
                                          id: existingToday.summary.id,
                                          entryDate:
                                              existingToday.summary.entryDate,
                                          revision:
                                              existingToday.summary.revision,
                                      },
                                  }
                                : {}),
                        },
                    };
                    if (!input.rolloverAction)
                        throw new ServiceError(
                            'CONFLICT',
                            existingToday
                                ? `It is now ${localToday}, which already has a saved entry. Choose whether to update today's entry or discard this draft.`
                                : `It is now ${localToday}. Confirm to save this draft as today's entry.`,
                            undefined,
                            undefined,
                            undefined,
                            rolloverMeta,
                        );
                    if (input.rolloverAction === 'save-for-today') {
                        if (existingToday)
                            throw new ServiceError(
                                'CONFLICT',
                                `It is now ${localToday}, which already has a saved entry. Choose whether to update today's entry or discard this draft.`,
                                undefined,
                                undefined,
                                undefined,
                                rolloverMeta,
                            );
                        targetEntryDate = localToday;
                    } else {
                        if (!existingToday)
                            throw new ServiceError(
                                'CONFLICT',
                                `Today (${localToday}) no longer has a saved entry. Confirm to save this draft for today.`,
                                undefined,
                                undefined,
                                undefined,
                                rolloverMeta,
                            );
                        if (
                            input.expectedTargetRevision === undefined ||
                            existingToday.summary.revision !==
                                input.expectedTargetRevision
                        )
                            throw new ServiceError(
                                'CONFLICT',
                                "Today's entry was updated elsewhere. Review it before replacing.",
                                undefined,
                                undefined,
                                undefined,
                                rolloverMeta,
                            );
                        targetEntryDate = localToday;
                        rolloverTarget = existingToday;
                    }
                }

                const old = rolloverTarget
                    ? rolloverTarget
                    : record.retakeId
                      ? localReflection(ctx, state, request, record.retakeId)
                      : input.replaceSample
                        ? localReflection(
                              ctx,
                              state,
                              request,
                              input.replaceSample.id,
                          )
                        : null;
                if (
                    input.replaceSample &&
                    (!old?.summary.sample ||
                        old.summary.entryDate !== targetEntryDate)
                )
                    throw new ServiceError(
                        'CONFLICT',
                        'Only a sample for this same day can be replaced.',
                    );
                if (
                    !rolloverTarget &&
                    old &&
                    old.summary.revision !==
                        (input.replaceSample?.expectedRevision ??
                            record.retakeRevision)
                )
                    throw new ServiceError(
                        'CONFLICT',
                        'This day was updated elsewhere. Its newer result is retained.',
                    );
                const duplicate = Object.values(state.reflections).find(
                    (r) =>
                        r.ownerId === account.id &&
                        r.summary.entryDate === targetEntryDate,
                );
                if (duplicate && duplicate.summary.id !== old?.summary.id)
                    throw new ServiceError(
                        'CONFLICT',
                        'Today already has a saved entry.',
                        undefined,
                        {
                            id: duplicate.summary.id,
                            entryDate: duplicate.summary.entryDate,
                            revision: duplicate.summary.revision,
                        },
                    );
                const next = structuredClone(submitted);
                next.ownerId = account.id;
                next.summary.entryDate = targetEntryDate;
                if (old) {
                    next.summary.id = old.summary.id;
                    next.summary.createdAt = old.summary.createdAt;
                    next.summary.revision = old.summary.revision + 1;
                    (state.revisions[old.summary.id] ||= []).push(old);
                } else next.summary.revision = 1;
                next.summary.sample =
                    !!old?.summary.sample &&
                    !input.replaceSample &&
                    !rolloverTarget;
                next.summary.sampleEdited = next.summary.sample;
                next.summary.updatedAt = ctx.now().toISOString();
                // Keep the day's existing outfit on retakes and rollover
                // updates; brand-new days (and sample replacements) start from
                // the default outfit.
                const preserveExistingOutfit = Boolean(
                    old && (next.summary.sample || !old.summary.sample),
                );
                next.summary.outfit = preserveExistingOutfit
                    ? (old?.summary.outfit ?? null)
                    : account.defaultOutfit;
                state.reflections[next.summary.id] = next;
                state.saveKeys[key] = {
                    fingerprint,
                    reflectionId: next.summary.id,
                };
                if (!next.summary.sample) {
                    awardDemoCheckin(
                        state,
                        account.id,
                        next.summary.entryDate,
                        next.summary.updatedAt,
                        !old || old.summary.sample,
                    );
                    awardDemoBadges(state, account.id, next.summary.updatedAt);
                }
                return next.summary;
            });
            return reflectionDto(saved);
        },
    );
}
