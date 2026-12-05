import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { MetFormsResponseSchema } from '../../../shared/contracts.ts';
import { ServiceError } from '../errors.ts';
import {
    answersDto,
    localReflection,
    owner,
    reflectionDto,
    resolveLiveBearer,
    sendExport,
    type ServerContext,
} from './context.ts';

const RESOLVED_FORM_CODE = /^[A-Z]{4}$/;

export function registerHistoryRoutes(
    app: FastifyInstance,
    ctx: ServerContext,
) {
    // Kept outside /api/v1/forms/* because the public catalog rule skips the
    // session hook for every path under /api/v1/forms/.
    app.get('/api/v1/met-forms', async (request) => {
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            const codes = ctx.liveStore.listMetFormCodes
                ? await ctx.liveStore.listMetFormCodes(
                      liveCaller.userId,
                      liveCaller.token,
                  )
                : [];
            return MetFormsResponseSchema.parse({ codes });
        }
        if (ctx.mode === 'live')
            throw new ServiceError('UNAUTHENTICATED', 'Sign in to continue.');
        const state = ctx.store.snapshot();
        const account = owner(ctx, state, request, true);
        const seen = new Set<string>();
        for (const record of Object.values(state.reflections)) {
            if (record.ownerId !== account.id || record.summary.sample)
                continue;
            const code = record.summary.result.code?.toUpperCase() ?? '';
            if (RESOLVED_FORM_CODE.test(code)) seen.add(code);
        }
        return MetFormsResponseSchema.parse({ codes: [...seen].sort() });
    });

    app.get('/api/v1/reflections', async (request) => {
        const query = z
            .object({
                source: z.enum(['saved', 'examples']).default('saved'),
                cursor: z.string().optional(),
                limit: z.coerce.number().int().min(1).max(50).default(20),
            })
            .strict()
            .parse(request.query);
        const liveCaller = await resolveLiveBearer(ctx, request);
        if (liveCaller) {
            const page = await ctx.liveStore.listReflections(
                liveCaller.userId,
                liveCaller.token,
                { cursor: query.cursor, limit: query.limit },
            );
            return {
                items: page.items.map((item) => reflectionDto(item)),
                nextCursor: page.nextCursor,
            };
        }
        if (ctx.mode === 'live')
            throw new ServiceError(
                'UNAUTHENTICATED',
                'Sign in to view your saved check-ins.',
            );
        const account = owner(ctx, ctx.store.snapshot(), request, true);
        const state = ctx.store.snapshot();
        const records = Object.values(state.reflections)
            .filter((r) => r.ownerId === account.id)
            .sort(
                (a, b) =>
                    b.summary.entryDate.localeCompare(a.summary.entryDate) ||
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
            const liveCaller = await resolveLiveBearer(ctx, request);
            if (liveCaller) {
                const found = await ctx.liveStore.readReflection(
                    request.params.id,
                    liveCaller.userId,
                    liveCaller.token,
                );
                if (!found)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That saved check-in was not found.',
                    );
                return reflectionDto(found);
            }
            if (ctx.mode === 'live')
                throw new ServiceError(
                    'UNAUTHENTICATED',
                    'Sign in to view your saved check-ins.',
                );
            return reflectionDto(
                localReflection(
                    ctx,
                    ctx.store.snapshot(),
                    request,
                    request.params.id,
                ).summary,
            );
        },
    );

    app.get<{ Params: { id: string } }>(
        '/api/v1/reflections/:id/answers',
        async (request) => {
            const liveCaller = await resolveLiveBearer(ctx, request);
            if (liveCaller) {
                const record = await ctx.liveStore.readStoredReflection(
                    request.params.id,
                    liveCaller.userId,
                    liveCaller.token,
                );
                if (!record)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That saved check-in was not found.',
                    );
                return answersDto(ctx, record);
            }
            if (ctx.mode === 'live')
                throw new ServiceError(
                    'UNAUTHENTICATED',
                    'Sign in to view your saved check-ins.',
                );
            const record = localReflection(
                ctx,
                ctx.store.snapshot(),
                request,
                request.params.id,
            );
            return answersDto(ctx, record);
        },
    );

    app.delete<{ Params: { id: string } }>(
        '/api/v1/reflections/:id',
        async (request) => {
            const input = z
                .object({ expectedRevision: z.number().int() })
                .strict()
                .parse(request.body);
            const liveCaller = await resolveLiveBearer(ctx, request);
            if (liveCaller) {
                const removed = await ctx.liveStore.deleteReflection(
                    request.params.id,
                    liveCaller.userId,
                    liveCaller.token,
                    input.expectedRevision,
                );
                if (!removed)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That saved check-in was not found.',
                    );
                return { removed: true };
            }
            if (ctx.mode === 'live')
                throw new ServiceError(
                    'UNAUTHENTICATED',
                    'Sign in to manage your saved check-ins.',
                );
            await ctx.store.update((state) => {
                owner(ctx, state, request, true);
                const record = localReflection(
                    ctx,
                    state,
                    request,
                    request.params.id,
                );
                if (record.summary.revision !== input.expectedRevision)
                    throw new ServiceError(
                        'CONFLICT',
                        'This entry changed. Reload before removing it.',
                    );
                delete state.reflections[request.params.id];
                delete state.revisions[request.params.id];
                for (const [sessionId, session] of Object.entries(
                    state.checkins,
                )) {
                    if (session.retakeId === request.params.id) {
                        delete state.checkins[sessionId];
                    }
                }
            });
            return { removed: true };
        },
    );

    app.post<{ Params: { id: string } }>(
        '/api/v1/reflections/:id/export',
        async (request, reply) => {
            const liveCaller = await resolveLiveBearer(ctx, request);
            if (liveCaller) {
                const record = await ctx.liveStore.readStoredReflection(
                    request.params.id,
                    liveCaller.userId,
                    liveCaller.token,
                );
                if (!record)
                    throw new ServiceError(
                        'NOT_FOUND',
                        'That saved check-in was not found.',
                    );
                return sendExport(record, request.body, reply, false);
            }
            if (ctx.mode === 'live')
                throw new ServiceError(
                    'UNAUTHENTICATED',
                    'Sign in to export your saved check-ins.',
                );
            return sendExport(
                localReflection(
                    ctx,
                    ctx.store.snapshot(),
                    request,
                    request.params.id,
                ),
                request.body,
                reply,
                ctx.mode === 'demo',
            );
        },
    );
}
