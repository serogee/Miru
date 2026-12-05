import type { FastifyReply, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
    AccountSchema,
    emptyProfile,
    ReflectionSchema,
    ResultSchema,
    SessionSchema,
    type CheckinSession,
    type Preferences,
    type Profile,
} from '../../../shared/contracts.ts';
import {
    displayCopy,
    presentAnswer,
    presentReflection,
    presentResult,
    shapeCodeOf,
} from '../../../shared/presentation.ts';
import type { AIProvider } from '../ai.ts';
import { displayQuestions } from '../assessment.ts';
import { extractBearerToken, type ResolvedCaller } from '../auth/resolve.ts';
import { sharedRelease } from '../config.ts';
import { ServiceError } from '../errors.ts';
import type { Release, ReleaseTarget } from '../model.ts';
import type { SampleRecipes } from '../samples.ts';
import {
    defaultPreferences,
    type CheckinRecord,
    type DemoRepository,
    type LiveStore,
    type State,
    type StoredReflection,
} from '../store/types.ts';

export type LiveCaller = {
    userId: string;
    token: string;
};

export type ServerContext = {
    root: string;
    mode: 'demo' | 'live';
    now: () => Date;
    store: DemoRepository;
    liveStore: LiveStore;
    release: (id?: string) => Promise<Release>;
    target: () => Promise<ReleaseTarget>;
    sampleRecipes: SampleRecipes;
    aiProvider?: AIProvider;
    verifyToken: (token: string) => Promise<string | null>;
    hasLiveVerifier: boolean;
    resolveMinorLikelyOverride?: (caller: ResolvedCaller) => Promise<boolean>;
    rateLimiters: {
        allowUser: (key: string) => boolean;
        allowIp: (key: string) => boolean;
        allowChatUser: (key: string) => boolean;
        allowChatIp: (key: string) => boolean;
        allowPulseIp: (key: string) => boolean;
    };
    pulse?: {
        demoMode?: 'true' | 'false' | 'auto';
        minUsers?: number;
        cacheTtlMs?: number;
        overviewCacheTtlMs?: number;
    };
    requestBrowser: WeakMap<FastifyRequest, string>;
};

export function capabilitiesFor(mode: 'demo' | 'live') {
    return mode === 'demo'
        ? {
              authProviders: ['demo'] as const,
              sampleSeeding: true,
              demoImpersonation: true,
          }
        : {
              authProviders: ['google'] as const,
              sampleSeeding: false,
              demoImpersonation: false,
          };
}

export function reflectionDto(value: unknown) {
    return presentReflection(ReflectionSchema.parse(value));
}

export function newOwner(state: State) {
    const id = randomUUID();
    const profileId = randomUUID();
    state.profiles[profileId] = structuredClone(emptyProfile);
    state.owners[id] = {
        id,
        profileId,
        profileRevision: 0,
        preferences: structuredClone(defaultPreferences),
        setupStatus: 'not-started',
        hasSignedIn: false,
        seededSamplesVersion: null,
        defaultOutfit: null,
    };
    return id;
}

export function actor(
    ctx: ServerContext,
    state: State,
    request: FastifyRequest,
    signedIn = false,
) {
    const session = state.browserSessions[ctx.requestBrowser.get(request)!];
    if (!session || session.expiresAt <= ctx.now().getTime())
        throw new ServiceError(
            'UNAUTHENTICATED',
            'Your demo session expired. Open the account preview again.',
        );
    if (signedIn && !session.signedIn)
        throw new ServiceError(
            'UNAUTHENTICATED',
            'Continue with the demo account to save your check-in.',
        );
    return session;
}

export function owner(
    ctx: ServerContext,
    state: State,
    request: FastifyRequest,
    signedIn = false,
) {
    return state.owners[actor(ctx, state, request, signedIn).ownerId];
}

export function localCheckin(
    ctx: ServerContext,
    state: State,
    request: FastifyRequest,
    id: string,
) {
    const record = state.checkins[id];
    if (!record)
        throw new ServiceError(
            'NOT_FOUND',
            'That check-in is no longer available.',
        );
    if (record.ownerId !== actor(ctx, state, request).ownerId)
        throw new ServiceError(
            'FORBIDDEN',
            'This check-in belongs to another demo session.',
        );
    if (record.expiresAt <= ctx.now().getTime())
        throw new ServiceError(
            'UNAUTHENTICATED',
            'This draft expired. Start another check-in.',
        );
    return record;
}

export function localReflection(
    ctx: ServerContext,
    state: State,
    request: FastifyRequest,
    id: string,
) {
    const browser = actor(ctx, state, request, true);
    const record = state.reflections[id];
    if (!record)
        throw new ServiceError(
            'NOT_FOUND',
            'That saved check-in was not found.',
        );
    if (record.ownerId !== browser.ownerId)
        throw new ServiceError(
            'FORBIDDEN',
            'This check-in belongs to another demo session.',
        );
    return record;
}

export function resolveBrowserOwnerId(
    ctx: ServerContext,
    request: FastifyRequest,
): string | null {
    const token = ctx.requestBrowser.get(request);
    if (!token) return null;
    const session = ctx.store.snapshot().browserSessions[token];
    if (!session || session.expiresAt <= ctx.now().getTime()) return null;
    return session.ownerId;
}

export function resolveDemoUserId(
    ctx: ServerContext,
    request: FastifyRequest,
): string | null {
    const token = ctx.requestBrowser.get(request);
    if (!token) return null;
    const session = ctx.store.snapshot().browserSessions[token];
    if (
        !session ||
        !session.signedIn ||
        session.expiresAt <= ctx.now().getTime()
    )
        return null;
    return session.ownerId;
}

export async function resolveLiveBearer(
    ctx: ServerContext,
    request: FastifyRequest,
): Promise<LiveCaller | null> {
    const token = extractBearerToken(request);
    if (!token) return null;
    if (ctx.mode === 'demo' && !ctx.hasLiveVerifier) return null;
    const userId = await ctx.verifyToken(token);
    if (!userId)
        throw new ServiceError('UNAUTHENTICATED', 'Sign in again to continue.');
    return { userId, token };
}

/**
 * Resolve a check-in session for either a signed-in live caller (checking
 * Supabase `checkin_sessions` first, then same-browser guest fallback for
 * post-OAuth save flows) or a local/demo browser session.
 */
export async function resolveCheckinForCaller(
    ctx: ServerContext,
    request: FastifyRequest,
    id: string,
    liveCaller: LiveCaller | null,
): Promise<{ record: CheckinRecord; source: 'live' | 'local' }> {
    if (liveCaller) {
        if (ctx.mode === 'live') {
            const liveRecord = await ctx.liveStore.readCheckin(
                id,
                liveCaller.userId,
                liveCaller.token,
            );
            if (liveRecord) {
                if (liveRecord.expiresAt <= ctx.now().getTime())
                    throw new ServiceError(
                        'UNAUTHENTICATED',
                        'This draft expired. Start another check-in.',
                    );
                return { record: liveRecord, source: 'live' };
            }
        }
        const record = ctx.store.snapshot().checkins[id];
        if (!record)
            throw new ServiceError(
                'NOT_FOUND',
                'That check-in is no longer available.',
            );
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
        } else if (record.ownerId !== resolveBrowserOwnerId(ctx, request)) {
            throw new ServiceError(
                'FORBIDDEN',
                'This check-in belongs to another session.',
            );
        }
        return { record, source: 'local' };
    }
    return {
        record: localCheckin(ctx, ctx.store.snapshot(), request, id),
        source: 'local',
    };
}

export async function answersDto(ctx: ServerContext, record: StoredReflection) {
    const config = await ctx.release(record.summary.result.releaseId);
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
}

export async function sessionDto(
    ctx: ServerContext,
    record: CheckinRecord,
): Promise<CheckinSession> {
    const config = await ctx.release(record.releaseId);
    return SessionSchema.parse({
        id: record.id,
        releaseId: record.releaseId,
        questionnaireVersion: config.questions.version,
        entryDate: record.entryDate,
        revision: record.revision,
        retakeId: record.retakeId,
        categories: config.questions.categories.map((c) => ({
            ...c,
            label: displayCopy(c.label),
            description: displayCopy(c.description),
        })),
        questions: displayQuestions(config),
        answers: record.retakeId && record.revision === 0 ? [] : record.answers,
        note: record.note,
    });
}

export function accountDto(
    ctx: ServerContext,
    state: State,
    request: FastifyRequest,
) {
    const browser = actor(ctx, state, request);
    const account = state.owners[browser.ownerId];
    return AccountSchema.parse({
        signedIn: browser.signedIn,
        demo: ctx.mode === 'demo',
        mode: ctx.mode,
        capabilities: capabilitiesFor(ctx.mode),
        displayName: state.profiles[account.profileId].displayName,
        profileRevision: account.profileRevision,
        preferences: account.preferences,
        setupStatus: account.setupStatus,
        needsProfileSetup: browser.signedIn && browser.firstLoginSetupPending,
    });
}

export function anonymousLiveAccountDto(mode: 'demo' | 'live') {
    return AccountSchema.parse({
        signedIn: false,
        demo: false,
        mode,
        capabilities: capabilitiesFor(mode),
        displayName: '',
        profileRevision: 0,
        preferences: defaultPreferences,
        setupStatus: 'not-started',
        needsProfileSetup: false,
    });
}

export function liveAccountDto(
    mode: 'demo' | 'live',
    profile: Profile | null,
    settings: Preferences | null,
    overrides?: {
        setupStatus?: 'not-started' | 'completed' | 'skipped';
        needsProfileSetup?: boolean;
    },
) {
    return AccountSchema.parse({
        signedIn: true,
        demo: false,
        mode,
        capabilities: capabilitiesFor(mode),
        displayName: profile?.displayName ?? '',
        profileRevision: 0,
        preferences: settings ?? defaultPreferences,
        setupStatus:
            overrides?.setupStatus ?? (profile ? 'completed' : 'not-started'),
        needsProfileSetup: overrides?.needsProfileSetup ?? !profile,
    });
}

export async function measurementGuidance(ctx: ServerContext) {
    const [minimum, maximum] = sharedRelease(await ctx.target()).bodyRules
        .supportedAgeYears;
    return `Build selection uses BMI for age at measurement, for ages ${minimum} through ${maximum}. This is a customizable artwork rule, not a health assessment.`;
}

export function sendExport(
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
        entryDate: record.summary.entryDate,
        ...(input.answers
            ? { answers: record.answers.map(presentAnswer), note: record.note }
            : {}),
        ...(input.result
            ? {
                  result: exportedResult(record.summary.result),
                  outfit: record.summary.outfit ?? null,
              }
            : {}),
    };
    reply.header(
        'Content-Disposition',
        'attachment; filename="miru-' +
            record.summary.entryDate +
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
        shapeCode: shapeCodeOf(result),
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
        ...(result.methods ? { methods: result.methods } : {}),
        disclosure: result.disclosure,
    };
}

function formatExportDimension(
    d: z.infer<typeof ResultSchema>['dimensions'][number],
) {
    if (typeof d.tScore === 'number') {
        const roundedT = Math.round(d.tScore);
        const details: string[] = [];
        if (typeof d.standardError === 'number') {
            details.push(`SE ${Math.round(d.standardError)}`);
        }
        if (d.normBand) {
            details.push(d.normBand);
        }
        const suffix = details.length ? ` (${details.join(', ')})` : '';
        return `${d.label}: T ${roundedT}${suffix} (${d.answered}/${d.total})`;
    }
    return `${d.label}: ${d.percentage === null ? 'Unresolved' : `${d.percentage.toFixed(1)} points`} (${d.answered}/${d.total})`;
}

function exportText(value: {
    demo: boolean;
    sample: boolean;
    sampleEdited: boolean;
    entryDate: string;
    answers?: StoredReflection['answers'];
    note?: string;
    result?: ReturnType<typeof exportedResult>;
    outfit?: StoredReflection['summary']['outfit'];
}) {
    const lines = [
        value.demo ? 'Miru demo check-in' : 'Miru check-in',
        `${value.entryDate} (past 7 days)`,
        ...(value.sample
            ? [value.sampleEdited ? 'Edited sample entry' : 'Sample entry']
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
    if (value.result) {
        const outfitEntries = value.outfit
            ? Object.entries(value.outfit).filter(([, id]) => Boolean(id))
            : [];
        lines.push(
            '',
            `${value.result.name} (${value.result.code ?? value.result.shapeCode})`,
            value.result.description,
            ...(value.result.contextCode
                ? [
                      `Check-in code: ${value.result.weeklyCode || value.result.shapeCode}; context: ${value.result.contextCode}`,
                  ]
                : ['Context not recorded']),
            ...value.result.contextDimensions.map(
                (d) =>
                    `${d.label}: ${d.letter || '?'} | ${d.meaning || 'Unresolved'} (${d.answered}/${d.total})`,
            ),
            ...value.result.dimensions.map(formatExportDimension),
            `Build: ${value.result.build.variant} (${value.result.build.source})`,
            ...(outfitEntries.length
                ? [
                      `Outfit: ${outfitEntries.map(([slot, id]) => `${slot}=${id}`).join(', ')}`,
                  ]
                : []),
            `Release: ${value.result.releaseId}`,
            value.result.disclosure,
        );
    }
    return lines.join('\n') + '\n';
}
