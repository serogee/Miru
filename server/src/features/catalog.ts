import type { FastifyInstance } from 'fastify';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { FormSchema } from '../../../shared/contracts.ts';
import { publicForm } from '../assessment.ts';
import { sha256 } from '../config.ts';
import { ServiceError } from '../errors.ts';
import type { ServerContext } from './context.ts';

export function registerCatalogRoutes(
    app: FastifyInstance,
    ctx: ServerContext,
) {
    app.get('/health', async () => ({ status: 'ok', mode: ctx.mode }));

    app.get('/api/v1/forms', async () => {
        const config = await ctx.release();
        return {
            forms: config.forms.forms.map((form) =>
                FormSchema.parse(publicForm(config, form.code)),
            ),
        };
    });

    app.get<{ Params: { code: string } }>(
        '/api/v1/forms/:code',
        async (request) => {
            const config = await ctx.release();
            const form = publicForm(config, request.params.code);
            if (!form)
                throw new ServiceError(
                    'NOT_FOUND',
                    'Choose a Mimu from the form guide.',
                );
            return FormSchema.parse(form);
        },
    );

    app.get<{ Params: { '*': string } }>('/media/*', async (request, reply) => {
        const file = request.params['*'];
        if (!ctx.media.has(file)) {
            for (const directory of await readdir(
                join(ctx.root, 'config/releases'),
                { withFileTypes: true },
            ))
                if (
                    directory.isDirectory() &&
                    /^[a-z0-9][a-z0-9.-]*$/.test(directory.name)
                )
                    await ctx.release(directory.name);
        }
        const hash = ctx.media.get(file);
        if (!hash)
            throw new ServiceError('NOT_FOUND', 'This artwork is unavailable.');
        const bytes = await readFile(join(ctx.root, 'media', file));
        if (sha256(bytes) !== hash)
            throw new ServiceError(
                'UNAVAILABLE',
                'This artwork needs to be restored from its published version.',
            );
        return reply
            .header('ETag', `"${hash}"`)
            .header('Cache-Control', 'public, max-age=31536000, immutable')
            .type('image/png')
            .send(bytes);
    });
}
