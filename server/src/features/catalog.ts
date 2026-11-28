import type { FastifyInstance } from 'fastify';
import { FormSchema } from '../../../shared/contracts.ts';
import { publicForm } from '../assessment.ts';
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
}
