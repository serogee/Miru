import { z } from 'zod';
import {
    AccountSchema,
    AppErrorSchema,
    AnswersResponseSchema,
    FormSchema,
    HistoryPageSchema,
    PreferencesSchema,
    PreviewSchema,
    ProfileResponseSchema,
    ReflectionSchema,
    SessionSchema,
} from '../../../../shared/contracts';
import { ApiFailure, type ApplicationServices } from '../contracts';
import { getLiveAccessToken } from '../../lib/auth';

export function createHttpServices(
    base = import.meta.env.VITE_API_BASE_URL || '/api/v1',
    getAccessToken: () => Promise<string | null> = getLiveAccessToken,
): ApplicationServices {
    async function send(
        method: string,
        path: string,
        payload?: unknown,
        signal?: AbortSignal,
    ): Promise<Response> {
        const controller = new AbortController();
        let timedOut = false;
        const timer = window.setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, 20000);
        const abort = () => controller.abort();
        signal?.addEventListener('abort', abort, { once: true });
        if (signal?.aborted) controller.abort();
        try {
            const token = await getAccessToken();
            const response = await fetch(base.replace(/\/$/, '') + path, {
                method,
                credentials: 'include',
                signal: controller.signal,
                headers: {
                    Accept: 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    ...(payload === undefined
                        ? {}
                        : { 'Content-Type': 'application/json' }),
                },
                ...(payload === undefined
                    ? {}
                    : { body: JSON.stringify(payload) }),
            });
            if (!response.ok) {
                const parsed = AppErrorSchema.safeParse(
                    await response.json().catch(() => null),
                );
                const unavailable = [502, 503, 504].includes(response.status);
                throw new ApiFailure(
                    parsed.success
                        ? parsed.data.error
                        : {
                              code: unavailable ? 'UNAVAILABLE' : 'UNEXPECTED',
                              message: unavailable
                                  ? 'The demo service is unavailable. Make sure it is running, then try again.'
                                  : 'The service returned an unreadable error. Please try again.',
                              retryable: true,
                          },
                );
            }
            return response;
        } catch (error) {
            if (error instanceof ApiFailure) throw error;
            throw new ApiFailure({
                code: controller.signal.aborted
                    ? timedOut
                        ? 'TIMEOUT'
                        : 'ABORTED'
                    : 'OFFLINE',
                message: timedOut
                    ? 'The request took too long. Your answers are still here.'
                    : controller.signal.aborted
                      ? 'The request was cancelled.'
                      : 'Miru could not reach the demo server. Start it and try again.',
                retryable: true,
            });
        } finally {
            window.clearTimeout(timer);
            signal?.removeEventListener('abort', abort);
        }
    }
    async function request<T>(
        method: string,
        path: string,
        schema: z.ZodType<T>,
        payload?: unknown,
        signal?: AbortSignal,
    ): Promise<T> {
        const response = await send(method, path, payload, signal);
        const parsed = schema.safeParse(
            await response.json().catch(() => null),
        );
        if (!parsed.success)
            throw new ApiFailure({
                code: 'UNEXPECTED',
                message:
                    'The response could not be read. Your saved check-ins have not been changed.',
                retryable: false,
            });
        return parsed.data;
    }
    const id = encodeURIComponent;
    return {
        getAccount: (signal) =>
            request('GET', '/account', AccountSchema, undefined, signal),
        signIn: (mode) =>
            request('POST', '/auth/preview', AccountSchema, { mode }),
        signOut: () => request('POST', '/auth/signout', AccountSchema),
        getProfile: (signal) =>
            request(
                'GET',
                '/profile',
                ProfileResponseSchema,
                undefined,
                signal,
            ),
        saveProfile: (profile, expectedRevision) =>
            request('PUT', '/profile', ProfileResponseSchema, {
                profile,
                expectedRevision,
            }),
        skipProfileSetup: (expectedRevision) =>
            request('POST', '/profile/skip', AccountSchema, {
                expectedRevision,
            }),
        applyProfile: (key, expectedRevision) =>
            request('POST', `/checkins/${id(key)}/profile`, SessionSchema, {
                expectedRevision,
            }),
        savePreferences: (preferences) =>
            request('PUT', '/preferences', PreferencesSchema, preferences),
        startCheckin: (input) =>
            request('POST', '/checkins', SessionSchema, input),
        getCheckin: (key, signal) =>
            request(
                'GET',
                `/checkins/${id(key)}`,
                SessionSchema,
                undefined,
                signal,
            ),
        saveDraft: (key, input) =>
            request('PUT', `/checkins/${id(key)}/draft`, SessionSchema, input),
        submit: (key, input) =>
            request(
                'POST',
                `/checkins/${id(key)}/submit`,
                PreviewSchema,
                input,
            ),
        getPreview: (key, previewId, signal) =>
            request(
                'GET',
                `/checkins/${id(key)}/previews/${id(previewId)}`,
                PreviewSchema,
                undefined,
                signal,
            ),
        getPreviewAnswers: (key, previewId, signal) =>
            request(
                'GET',
                `/checkins/${id(key)}/previews/${id(previewId)}/answers`,
                AnswersResponseSchema,
                undefined,
                signal,
            ),
        save: (key, previewId, idempotencyKey, replaceSample) =>
            request('POST', `/checkins/${id(key)}/save`, ReflectionSchema, {
                previewId,
                idempotencyKey,
                ...(replaceSample ? { replaceSample } : {}),
            }),
        listHistory: (input = {}, signal) => {
            const query = new URLSearchParams();
            Object.entries(input).forEach(([key, value]) => {
                if (value !== undefined) query.set(key, String(value));
            });
            return request(
                'GET',
                `/reflections?${query}`,
                HistoryPageSchema,
                undefined,
                signal,
            );
        },
        getReflection: (key, signal) =>
            request(
                'GET',
                `/reflections/${id(key)}`,
                ReflectionSchema,
                undefined,
                signal,
            ),
        getAnswers: (key, signal) =>
            request(
                'GET',
                `/reflections/${id(key)}/answers`,
                AnswersResponseSchema,
                undefined,
                signal,
            ),
        getForms: async (signal) =>
            (
                await request(
                    'GET',
                    '/forms',
                    z.object({ forms: z.array(FormSchema) }).strict(),
                    undefined,
                    signal,
                )
            ).forms,
        getForm: (code, signal) =>
            request('GET', `/forms/${id(code)}`, FormSchema, undefined, signal),
        removeReflection: async (key, expectedRevision) => {
            await request(
                'DELETE',
                `/reflections/${id(key)}`,
                z.object({ removed: z.literal(true) }),
                { expectedRevision },
            );
        },
        clearData: () =>
            request('POST', '/account/clear', AccountSchema, {
                confirm: 'clear-demo-data',
            }),
        exportReflection: async (key, input) =>
            (
                await send('POST', `/reflections/${id(key)}/export`, input)
            ).blob(),
        assetUrl: (path) =>
            new URL(path, new URL(base, window.location.origin)).toString(),
        exportPreview: async (key, previewId, input) =>
            (
                await send(
                    'POST',
                    `/checkins/${id(key)}/previews/${id(previewId)}/export`,
                    input,
                )
            ).blob(),
    };
}
