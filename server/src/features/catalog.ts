import type { FastifyInstance } from 'fastify';
import {
    CheckinConfigSchema,
    FormSchema,
    ReferencesResponseSchema,
} from '../../../shared/contracts.ts';
import { publicForm } from '../assessment.ts';
import { sharedRelease } from '../config.ts';
import { ServiceError } from '../errors.ts';
import type { Release } from '../model.ts';
import type { ServerContext } from './context.ts';

function buildReferenceGroup(
    release: Release,
    label: string,
    fallbackAgeRange: string | null,
) {
    return {
        releaseId: release.manifest.releaseId,
        label,
        ageRange: release.references?.ageRange ?? fallbackAgeRange,
        placeholder: release.references?.placeholder ?? false,
        notice: release.references?.notice ?? null,
        disclosure: [release.rules.disclosure, release.context?.disclosure]
            .filter(Boolean)
            .join(' '),
        scoringNotes: release.references?.scoringNotes ?? [],
        entries: release.references?.entries ?? [],
    };
}

export function registerCatalogRoutes(
    app: FastifyInstance,
    ctx: ServerContext,
) {
    app.get('/health', async () => ({ status: 'ok', mode: ctx.mode }));

    app.get('/api/v1/checkin-config', async () => {
        const active = await ctx.target();
        return CheckinConfigSchema.parse({
            ageRouting: {
                enabled: active.kind === 'pair',
                minAge: 13,
                pediatricMaxAge: 17,
            },
        });
    });

    app.get('/api/v1/references', async () => {
        const active = await ctx.target();
        const shared = sharedRelease(active);
        const groups =
            active.kind === 'single'
                ? [
                      buildReferenceGroup(
                          active.release,
                          'Active weekly questionnaire',
                          null,
                      ),
                  ]
                : [
                      buildReferenceGroup(
                          active.pediatric,
                          'Youth questionnaire (ages 13-17)',
                          '13-17',
                      ),
                      buildReferenceGroup(
                          active.adult,
                          'Adult questionnaire (ages 18+)',
                          '18+',
                      ),
                  ];
        return ReferencesResponseSchema.parse({
            mode: active.kind,
            groups,
            bodyReference: {
                id: shared.reference.id,
                source: shared.reference.source,
                version: shared.reference.version,
                supportedAgeYears: shared.bodyRules.supportedAgeYears,
            },
        });
    });

    app.get('/api/v1/forms', async () => {
        const config = sharedRelease(await ctx.target());
        return {
            forms: config.forms.forms.map((form) =>
                FormSchema.parse(publicForm(config, form.code)),
            ),
        };
    });

    app.get<{ Params: { code: string } }>(
        '/api/v1/forms/:code',
        async (request) => {
            const config = sharedRelease(await ctx.target());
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
