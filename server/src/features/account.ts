import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
    emptyProfile,
    BodyProportionSchema,
    PreferencesSchema,
    ProfileResponseSchema,
    ProfileSchema,
    ThemeSchema,
} from '../../../shared/contracts.ts';
import { REMINDER_TIME_PATTERN } from '../../../shared/reminder.ts';
import { shapeCodeOf } from '../../../shared/presentation.ts';
import { balanceOf } from '../../../shared/rewards.ts';
import { validateProfile } from '../assessment.ts';
import { completedYears, normalizeTimeZone, today } from '../dates.ts';
import { ServiceError } from '../errors.ts';
import { seedSampleWeeks } from '../samples.ts';
import { defaultPreferences, type StoredReflection } from '../store/types.ts';
import {
    accountDto,
    actor,
    anonymousLiveAccountDto,
    liveAccountDto,
    measurementGuidance,
    newOwner,
    owner,
    resolveLiveBearer,
    type ServerContext,
} from './context.ts';
import { demoWallet } from './wardrobe.ts';

function serializeExportReflection(record: StoredReflection) {
    return {
        id: record.summary.id,
        entryDate: record.summary.entryDate,
        revision: record.summary.revision,
        createdAt: record.summary.createdAt,
        updatedAt: record.summary.updatedAt,
        sample: record.summary.sample,
        shapeCode: shapeCodeOf(record.summary.result),
        outfit: record.summary.outfit ?? null,
        result: record.summary.result,
        answers: record.answers,
        note: record.note,
    };
}

export function registerAccountRoutes(
    app: FastifyInstance,
    ctx: ServerContext,
) {
    app.get('/api/v1/account', async (request) => {
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            const [profile, settings] = await Promise.all([
                ctx.liveStore.readProfile(liveCaller.userId, liveCaller.token),
                ctx.liveStore.readSettings(liveCaller.userId, liveCaller.token),
            ]);
            return liveAccountDto(ctx.mode, profile, settings);
        }
        if (ctx.mode === 'live' && !ctx.requestBrowser.has(request)) {
            return anonymousLiveAccountDto(ctx.mode);
        }
        return accountDto(ctx, ctx.store.snapshot(), request);
    });

    app.post('/api/v1/auth/preview', async (request) => {
        if (ctx.mode === 'live')
            throw new ServiceError(
                'FORBIDDEN',
                'Demo sign-in is disabled in live mode.',
            );
        const input = z
            .object({ mode: z.enum(['first', 'returning']) })
            .strict()
            .parse(request.body);
        const target = await ctx.target();
        await ctx.store.update((state) => {
            const browser = actor(ctx, state, request);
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
            if (
                account.preferences.timeZone === null &&
                browser.timeZone !== null
            ) {
                account.preferences.timeZone = browser.timeZone;
            }
            browser.firstLoginSetupPending = !account.hasSignedIn;
            if (browser.firstLoginSetupPending)
                account.setupStatus = 'not-started';
            account.hasSignedIn = true;
            browser.signedIn = true;
            browser.lastAccountId = browser.ownerId;
            seedSampleWeeks(
                state,
                browser.ownerId,
                target,
                ctx.sampleRecipes,
                ctx.now(),
            );
        });
        return accountDto(ctx, ctx.store.snapshot(), request);
    });

    app.post('/api/v1/auth/signout', async (request) => {
        if (ctx.mode === 'live' && !ctx.requestBrowser.has(request)) {
            return anonymousLiveAccountDto(ctx.mode);
        }
        await ctx.store.update((state) => {
            const browser = actor(ctx, state, request);
            browser.lastAccountId = browser.signedIn
                ? browser.ownerId
                : browser.lastAccountId;
            browser.ownerId = newOwner(state);
            browser.signedIn = false;
            browser.firstLoginSetupPending = false;
        });
        return accountDto(ctx, ctx.store.snapshot(), request);
    });

    app.get('/api/v1/profile', async (request) => {
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            const [profileData, settings] = await Promise.all([
                ctx.liveStore.readProfile(liveCaller.userId, liveCaller.token),
                ctx.liveStore.readSettings(liveCaller.userId, liveCaller.token),
            ]);
            const profile = profileData ?? emptyProfile;
            return ProfileResponseSchema.parse({
                measurementGuidance: await measurementGuidance(ctx),
                profile,
                revision: 0,
                ageYears: profile.dateOfBirth
                    ? completedYears(
                          profile.dateOfBirth,
                          today(ctx.now(), settings?.timeZone ?? null),
                      )
                    : null,
            });
        }
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        const state = ctx.store.snapshot();
        const browser = actor(ctx, state, request);
        const account = state.owners[browser.ownerId];
        const profile = state.profiles[account.profileId];
        const timeZone =
            account.preferences.timeZone ?? browser.timeZone ?? null;
        return ProfileResponseSchema.parse({
            measurementGuidance: await measurementGuidance(ctx),
            profile,
            revision: account.profileRevision,
            ageYears: profile.dateOfBirth
                ? completedYears(
                      profile.dateOfBirth,
                      today(ctx.now(), timeZone),
                  )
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
        const profile = validateProfile(input.profile, ctx.now());
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            const [saved, settings] = await Promise.all([
                ctx.liveStore.writeProfile(
                    liveCaller.userId,
                    liveCaller.token,
                    profile,
                ),
                ctx.liveStore.readSettings(liveCaller.userId, liveCaller.token),
            ]);
            return ProfileResponseSchema.parse({
                measurementGuidance: await measurementGuidance(ctx),
                profile: saved,
                revision: 0,
                ageYears: saved.dateOfBirth
                    ? completedYears(
                          saved.dateOfBirth,
                          today(ctx.now(), settings?.timeZone ?? null),
                      )
                    : null,
            });
        }
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        await ctx.store.update((state) => {
            const account = owner(ctx, state, request);
            if (account.profileRevision !== input.expectedRevision)
                throw new ServiceError(
                    'CONFLICT',
                    'The profile changed. Reload it before saving.',
                );
            const id = randomUUID();
            state.profiles[id] = profile;
            account.profileId = id;
            account.profileRevision++;
            account.setupStatus = 'completed';
            actor(ctx, state, request).firstLoginSetupPending = false;
        });
        const state = ctx.store.snapshot();
        const browser = actor(ctx, state, request);
        const account = state.owners[browser.ownerId];
        const timeZone =
            account.preferences.timeZone ?? browser.timeZone ?? null;
        return ProfileResponseSchema.parse({
            measurementGuidance: await measurementGuidance(ctx),
            profile,
            revision: account.profileRevision,
            ageYears: profile.dateOfBirth
                ? completedYears(
                      profile.dateOfBirth,
                      today(ctx.now(), timeZone),
                  )
                : null,
        });
    });

    app.post('/api/v1/profile/skip', async (request) => {
        const input = z
            .object({ expectedRevision: z.number().int() })
            .strict()
            .parse(request.body);
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            const existing = await ctx.liveStore.readProfile(
                liveCaller.userId,
                liveCaller.token,
            );
            if (!existing)
                await ctx.liveStore.writeProfile(
                    liveCaller.userId,
                    liveCaller.token,
                    emptyProfile,
                );
            const settings = await ctx.liveStore.readSettings(
                liveCaller.userId,
                liveCaller.token,
            );
            return liveAccountDto(ctx.mode, existing, settings, {
                setupStatus: 'skipped',
                needsProfileSetup: false,
            });
        }
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        await ctx.store.update((state) => {
            const account = owner(ctx, state, request);
            if (account.profileRevision !== input.expectedRevision)
                throw new ServiceError(
                    'CONFLICT',
                    'The profile changed. Reload it before continuing.',
                );
            if (account.setupStatus === 'not-started')
                account.setupStatus = 'skipped';
            actor(ctx, state, request).firstLoginSetupPending = false;
        });
        return accountDto(ctx, ctx.store.snapshot(), request);
    });

    app.put('/api/v1/preferences', async (request) => {
        // Older clients may leave out the newer preferences.
        const input = PreferencesSchema.omit({
            autoAdvance: true,
            bodyProportion: true,
            theme: true,
            timeZone: true,
            reminderEnabled: true,
            reminderTime: true,
            shareAnonymousPulse: true,
        })
            .extend({
                autoAdvance: z.boolean().optional(),
                bodyProportion: BodyProportionSchema.optional(),
                theme: ThemeSchema.optional(),
                timeZone: z.string().nullable().optional(),
                reminderEnabled: z.boolean().optional(),
                reminderTime: z
                    .string()
                    .regex(REMINDER_TIME_PATTERN)
                    .optional(),
                shareAnonymousPulse: z.boolean().optional(),
            })
            .parse(request.body);
        const normalizedTz =
            input.timeZone === undefined
                ? undefined
                : normalizeTimeZone(input.timeZone);
        const patch = {
            ...input,
            ...(normalizedTz !== undefined ? { timeZone: normalizedTz } : {}),
        };
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            const current =
                (await ctx.liveStore.readSettings(
                    liveCaller.userId,
                    liveCaller.token,
                )) ?? defaultPreferences;
            const next = PreferencesSchema.parse({ ...current, ...patch });
            return ctx.liveStore.writeSettings(
                liveCaller.userId,
                liveCaller.token,
                next,
            );
        }
        if (ctx.mode === 'live') {
            return PreferencesSchema.parse({ ...defaultPreferences, ...patch });
        }
        let preferences = defaultPreferences;
        await ctx.store.update((state) => {
            const account = owner(ctx, state, request);
            preferences = PreferencesSchema.parse({
                ...account.preferences,
                ...patch,
            });
            account.preferences = preferences;
        });
        return preferences;
    });

    app.get('/api/v1/account/export', async (request, reply) => {
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            const [profileData, settings, reflections, wallet, badges] =
                await Promise.all([
                    ctx.liveStore.readProfile(
                        liveCaller.userId,
                        liveCaller.token,
                    ),
                    ctx.liveStore.readSettings(
                        liveCaller.userId,
                        liveCaller.token,
                    ),
                    ctx.liveStore.listAllStoredReflections
                        ? ctx.liveStore.listAllStoredReflections(
                              liveCaller.userId,
                              liveCaller.token,
                          )
                        : Promise.resolve([]),
                    ctx.liveStore.readWallet
                        ? ctx.liveStore.readWallet(
                              liveCaller.userId,
                              liveCaller.token,
                          )
                        : Promise.resolve({
                              entries: [],
                              owned: [],
                              defaultOutfit: null,
                          }),
                    ctx.liveStore.readBadges
                        ? ctx.liveStore.readBadges(
                              liveCaller.userId,
                              liveCaller.token,
                          )
                        : Promise.resolve([]),
                ]);
            const preferences = settings ?? defaultPreferences;
            const ledger = [...wallet.entries]
                .reverse()
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            const owned = [...wallet.owned].sort();
            const earnedBadges = [...badges].sort(
                (a, b) =>
                    a.earnedOn.localeCompare(b.earnedOn) ||
                    a.id.localeCompare(b.id),
            );
            const filename = `miru-account-export-${today(ctx.now(), preferences.timeZone)}.json`;
            reply
                .header('Content-Type', 'application/json; charset=utf-8')
                .header(
                    'Content-Disposition',
                    `attachment; filename="${filename}"`,
                )
                .header('Cache-Control', 'no-store');
            return JSON.stringify(
                {
                    exportedAt: ctx.now().toISOString(),
                    profile: profileData ?? emptyProfile,
                    preferences: {
                        ...preferences,
                        defaultOutfit: wallet.defaultOutfit,
                    },
                    reflections: reflections.map(serializeExportReflection),
                    dew: {
                        balance: balanceOf(wallet.entries),
                        ledger,
                    },
                    wardrobe: {
                        owned,
                        defaultOutfit: wallet.defaultOutfit,
                    },
                    badges: earnedBadges,
                },
                null,
                2,
            );
        }
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        const state = ctx.store.snapshot();
        const browser = actor(ctx, state, request, true);
        const account = state.owners[browser.ownerId]!;
        const profile = state.profiles[account.profileId] ?? emptyProfile;
        const reflections = Object.values(state.reflections)
            .filter((record) => record.ownerId === browser.ownerId)
            .sort(
                (a, b) =>
                    b.summary.entryDate.localeCompare(a.summary.entryDate) ||
                    a.summary.id.localeCompare(b.summary.id),
            );
        const wallet = demoWallet(state, browser.ownerId);
        const badges = Object.entries(state.badges[browser.ownerId] ?? {})
            .map(([id, badge]) => ({ id, ...badge }))
            .sort(
                (a, b) =>
                    a.earnedOn.localeCompare(b.earnedOn) ||
                    a.id.localeCompare(b.id),
            );
        const timeZone =
            account.preferences.timeZone ?? browser.timeZone ?? null;
        const filename = `miru-account-export-${today(ctx.now(), timeZone)}.json`;
        reply
            .header('Content-Type', 'application/json; charset=utf-8')
            .header('Content-Disposition', `attachment; filename="${filename}"`)
            .header('Cache-Control', 'no-store');
        return JSON.stringify(
            {
                exportedAt: ctx.now().toISOString(),
                profile,
                preferences: {
                    ...account.preferences,
                    defaultOutfit: wallet.defaultOutfit,
                },
                reflections: reflections.map(serializeExportReflection),
                dew: {
                    balance: wallet.balance,
                    ledger: wallet.entries,
                },
                wardrobe: {
                    owned: wallet.owned,
                    defaultOutfit: wallet.defaultOutfit,
                },
                badges,
            },
            null,
            2,
        );
    });

    app.post('/api/v1/account/clear', async (request) => {
        z.object({ confirm: z.enum(['clear-demo-data', 'clear-data']) })
            .strict()
            .parse(request.body);
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            await ctx.liveStore.clearUserData(
                liveCaller.userId,
                liveCaller.token,
            );
            return liveAccountDto(ctx.mode, null, null, {
                setupStatus: 'not-started',
                needsProfileSetup: true,
            });
        }
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        await ctx.store.update((state) => {
            const browser = actor(ctx, state, request);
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
            delete state.dew[id];
            delete state.wardrobe[id];
            delete state.badges[id];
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
        return accountDto(ctx, ctx.store.snapshot(), request);
    });
}
