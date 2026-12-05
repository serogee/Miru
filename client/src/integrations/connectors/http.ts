import { z } from 'zod';
import {
    AccountSchema,
    AppErrorSchema,
    AnswersResponseSchema,
    BadgesResponseSchema,
    FormSchema,
    HistoryPageSchema,
    MetFormsResponseSchema,
    PreferencesSchema,
    PreviewSchema,
    ProfileResponseSchema,
    RecapOpenResponseSchema,
    ReferencesResponseSchema,
    ReflectionSchema,
    SessionSchema,
    WalletSchema,
    type AiTarget,
} from '../../../../shared/contracts';
import {
    PulseDriftResponseSchema,
    PulseOverviewResponseSchema,
    PulseResponseSchema,
} from '../../../../shared/pulse';
import {
    ApiFailure,
    type ApplicationServices,
    type ChatReply,
    type ChatTurn,
    type SuggestionResult,
} from '../contracts';
import { getLiveAccessToken } from '../../lib/auth';
import { isSupabaseConfigured } from '../../lib/supabase';

const STATIC_AI_FALLBACK = {
    intro: 'Here are a few gentle ideas for the days ahead.',
    suggestions: [
        'Try a short, steady wind-down before bed.',
        'Step outside for a few minutes if you can.',
        'Keep meals and drinks at regular times.',
        'Reach out to someone you trust if things feel heavy.',
    ],
};

type StreamEvent = {
    type?: string;
    text?: string;
    status?: string;
    reason?: ChatReply extends { status: 'fallback'; reason: infer R }
        ? R
        : never;
};

function browserTimeZone(): string | null {
    try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        return typeof tz === 'string' && tz.length > 0 ? tz : null;
    } catch {
        return null;
    }
}

export function createHttpServices(
    base = import.meta.env.VITE_API_BASE_URL || '/api/v1',
    getAccessToken: () => Promise<string | null> = getLiveAccessToken,
): ApplicationServices {
    const apiBase = base.replace(/\/$/, '');
    const isLiveRuntime =
        isSupabaseConfigured() && import.meta.env.MODE !== 'test';

    async function authHeaders(extra?: Record<string, string>) {
        const token = await getAccessToken();
        const tz = !token ? browserTimeZone() : null;
        return {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(tz ? { 'X-Miru-Timezone': tz } : {}),
            ...extra,
        };
    }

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
            const response = await fetch(apiBase + path, {
                method,
                credentials: 'include',
                signal: controller.signal,
                headers: await authHeaders({
                    Accept: 'application/json',
                    ...(payload === undefined
                        ? {}
                        : { 'Content-Type': 'application/json' }),
                }),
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
                                  ? isLiveRuntime
                                      ? 'Miru is temporarily unavailable. Please try again.'
                                      : 'The demo service is unavailable. Make sure it is running, then try again.'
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
                      : isLiveRuntime
                        ? 'Miru could not reach the server. Check your connection and try again.'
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

    async function requestSuggestions(
        target: AiTarget,
        signal?: AbortSignal,
    ): Promise<SuggestionResult> {
        let response: Response;
        const requestSignal =
            signal ??
            (typeof AbortSignal.timeout === 'function'
                ? AbortSignal.timeout(20000)
                : undefined);
        try {
            response = await fetch(`${apiBase}/ai/suggestions`, {
                method: 'POST',
                credentials: 'include',
                signal: requestSignal,
                headers: await authHeaders({
                    'Content-Type': 'application/json',
                }),
                body: JSON.stringify({ target }),
            });
        } catch {
            return {
                status: 'fallback',
                reason: 'unavailable',
                ...STATIC_AI_FALLBACK,
            };
        }
        if (!response.ok) {
            if (response.status === 401)
                return { status: 'error', message: 'Please sign in first.' };
            if (response.status === 429)
                return {
                    status: 'error',
                    message: 'Too many suggestions. Try again later.',
                };
            return {
                status: 'fallback',
                reason: 'error',
                ...STATIC_AI_FALLBACK,
            };
        }
        return (await response.json()) as SuggestionResult;
    }

    async function sendChatTurn(
        target: AiTarget,
        transcript: ChatTurn[],
        onDelta: (text: string) => void,
        signal?: AbortSignal,
    ): Promise<ChatReply> {
        let response: Response;
        const requestSignal =
            signal ??
            (typeof AbortSignal.timeout === 'function'
                ? AbortSignal.timeout(30000)
                : undefined);
        const wireTurns = transcript.map(({ role, text }) => ({ role, text }));
        try {
            response = await fetch(`${apiBase}/ai/chat`, {
                method: 'POST',
                credentials: 'include',
                signal: requestSignal,
                headers: await authHeaders({
                    'Content-Type': 'application/json',
                }),
                body: JSON.stringify({ target, turns: wireTurns }),
            });
        } catch {
            return {
                status: 'error',
                message: 'Connection unavailable. Please try again.',
            };
        }
        if (response.status === 401)
            return { status: 'error', message: 'Please sign in first.' };
        if (response.status === 429)
            return {
                status: 'error',
                message: 'Too many messages. Try again later.',
            };
        if (!response.ok || !response.body)
            return {
                status: 'error',
                message: 'Something went wrong. Please try again.',
            };

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let text = '';
        let done: { status: string; reason?: StreamEvent['reason'] } | null =
            null;
        try {
            for (;;) {
                const { done: end, value } = await reader.read();
                if (end) break;
                buffer += decoder
                    .decode(value, { stream: true })
                    .replace(/\r\n/g, '\n');
                let boundary: number;
                while ((boundary = buffer.indexOf('\n\n')) >= 0) {
                    const frame = buffer.slice(0, boundary);
                    buffer = buffer.slice(boundary + 2);
                    const line = frame
                        .split('\n')
                        .find((entry) => entry.startsWith('data:'));
                    if (!line) continue;
                    let event: StreamEvent;
                    try {
                        event = JSON.parse(line.slice(5).trim()) as StreamEvent;
                    } catch {
                        continue;
                    }
                    if (
                        event.type === 'delta' &&
                        typeof event.text === 'string'
                    ) {
                        text += event.text;
                        onDelta(event.text);
                    } else if (event.type === 'done' && event.status) {
                        done = { status: event.status, reason: event.reason };
                    }
                }
            }
        } catch {
            return {
                status: 'error',
                message: 'Connection lost. Please try again.',
            };
        } finally {
            reader.releaseLock();
        }
        if (!done)
            return {
                status: 'error',
                message: 'Something went wrong. Please try again.',
            };
        if (done.status === 'fallback')
            return {
                status: 'fallback',
                reason: done.reason ?? 'unavailable',
                text,
            };
        return { status: 'ok', text };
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
        getReferences: (signal, releaseId) =>
            request(
                'GET',
                releaseId
                    ? `/references?releaseId=${encodeURIComponent(releaseId)}`
                    : '/references',
                ReferencesResponseSchema,
                undefined,
                signal,
            ),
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
        save: (key, previewId, idempotencyKey, options) => {
            const payload: Record<string, unknown> = {
                previewId,
                idempotencyKey,
            };
            if (options) {
                if ('id' in options) {
                    payload.replaceSample = options;
                } else {
                    if (options.replaceSample)
                        payload.replaceSample = options.replaceSample;
                    if (options.rolloverAction)
                        payload.rolloverAction = options.rolloverAction;
                    if (options.expectedTargetRevision !== undefined)
                        payload.expectedTargetRevision =
                            options.expectedTargetRevision;
                }
            }
            return request(
                'POST',
                `/checkins/${id(key)}/save`,
                ReflectionSchema,
                payload,
            );
        },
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
        exportAccount: async () =>
            (await send('GET', '/account/export')).blob(),
        clearData: () =>
            request('POST', '/account/clear', AccountSchema, {
                confirm: 'clear-demo-data',
            }),
        getWallet: (signal) =>
            request('GET', '/wallet', WalletSchema, undefined, signal),
        getBadges: (signal) =>
            request('GET', '/badges', BadgesResponseSchema, undefined, signal),
        unlockItem: (itemId) =>
            request('POST', '/wardrobe/unlock', WalletSchema, { itemId }),
        setDefaultOutfit: (outfit) =>
            request('PUT', '/wardrobe/default', WalletSchema, { outfit }),
        setTodayOutfit: (outfit) =>
            request('PUT', '/wardrobe/today', ReflectionSchema, { outfit }),
        getMetForms: async (signal) =>
            (
                await request(
                    'GET',
                    '/met-forms',
                    MetFormsResponseSchema,
                    undefined,
                    signal,
                )
            ).codes,
        openRecap: (weekStart) =>
            request(
                'POST',
                `/recaps/${encodeURIComponent(weekStart)}/open`,
                RecapOpenResponseSchema,
            ),
        exportReflection: async (key, input) =>
            (
                await send('POST', `/reflections/${id(key)}/export`, input)
            ).blob(),
        exportPreview: async (key, previewId, input) =>
            (
                await send(
                    'POST',
                    `/checkins/${id(key)}/previews/${id(previewId)}/export`,
                    input,
                )
            ).blob(),
        requestSuggestions,
        sendChatTurn,
        getPulse: (input, signal) => {
            const query = new URLSearchParams();
            if (input?.window) query.set('window', input.window);
            if (input?.release) query.set('release', input.release);
            const suffix = query.toString() ? `?${query}` : '';
            return request(
                'GET',
                `/pulse${suffix}`,
                PulseResponseSchema,
                undefined,
                signal,
            );
        },
        getPulseDrift: (input, signal) => {
            const query = new URLSearchParams();
            if (input?.scope) query.set('scope', input.scope);
            if (input?.window) query.set('window', input.window);
            if (input?.dims && input.dims.length > 0) {
                query.set('dims', input.dims.join(','));
            }
            if (input?.leans?.rest) query.set('rest', input.leans.rest);
            if (input?.leans?.feelings)
                query.set('feelings', input.leans.feelings);
            if (input?.leans?.pressure)
                query.set('pressure', input.leans.pressure);
            if (input?.leans?.energy) query.set('energy', input.leans.energy);
            const suffix = query.toString() ? `?${query}` : '';
            return request(
                'GET',
                `/pulse/drift${suffix}`,
                PulseDriftResponseSchema,
                undefined,
                signal,
            );
        },
        getPulseOverview: (input, signal) => {
            const query = new URLSearchParams();
            if (input?.window) query.set('window', input.window);
            const suffix = query.toString() ? `?${query}` : '';
            return request(
                'GET',
                `/pulse/overview${suffix}`,
                PulseOverviewResponseSchema,
                undefined,
                signal,
            );
        },
    };
}
