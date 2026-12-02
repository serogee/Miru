import type { AIConnector, AIProvider, ConnectorConfig } from './types.ts';

const VERTEX_MODEL_ALIASES: Record<string, string> = {
    'gemini-flash-lite-latest': 'gemini-2.5-flash-lite',
    'gemini-flash-latest': 'gemini-2.5-flash',
};

function isVertexExpress(config: ConnectorConfig): boolean {
    if (config.baseUrl) {
        return config.baseUrl.includes('aiplatform.googleapis.com');
    }
    return config.apiKey.startsWith('AQ.');
}

function supportsThinkingBudget(model: string): boolean {
    return (
        /^gemini-2\.5-/i.test(model) ||
        /^gemini-flash(?:-lite)?-latest$/i.test(model)
    );
}

const RETRYABLE_MODEL_STATUSES = new Set([404, 429, 500, 502, 503]);
const MIN_FALLBACK_BUDGET_MS = 3500;

function safetySettingsFor(minorLikely?: boolean) {
    return [
        {
            category: 'HARM_CATEGORY_HATE_SPEECH',
            threshold: 'BLOCK_MEDIUM_AND_ABOVE',
        },
        {
            category: 'HARM_CATEGORY_HARASSMENT',
            threshold: 'BLOCK_MEDIUM_AND_ABOVE',
        },
        {
            category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
            threshold: minorLikely
                ? 'BLOCK_LOW_AND_ABOVE'
                : 'BLOCK_MEDIUM_AND_ABOVE',
        },
        {
            category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
            threshold: minorLikely
                ? 'BLOCK_LOW_AND_ABOVE'
                : 'BLOCK_MEDIUM_AND_ABOVE',
        },
    ];
}

function sanitizeErrorDetail(raw: string, apiKey: string): string {
    let text = raw;
    if (apiKey) text = text.replaceAll(apiKey, '[redacted]');
    text = text.replace(
        /\b(?:AIza[A-Za-z0-9_-]{10,}|AQ\.[A-Za-z0-9_.-]{10,})\b/g,
        '[redacted]',
    );
    return text.replace(/\s+/g, ' ').trim().slice(0, 160);
}

async function readErrorDetail(
    response: Response,
    apiKey: string,
): Promise<string> {
    try {
        const body = await response.text();
        if (!body) return '';
        try {
            const parsed = JSON.parse(body) as {
                error?: { status?: string; message?: string };
            };
            const parts = [parsed.error?.status, parsed.error?.message].filter(
                (v): v is string =>
                    typeof v === 'string' && v.trim().length > 0,
            );
            if (parts.length)
                return sanitizeErrorDetail(parts.join(' - '), apiKey);
        } catch {
            // Fall through to plain text sanitization.
        }
        return sanitizeErrorDetail(body, apiKey);
    } catch {
        return '';
    }
}

/**
 * Google Gemini REST adapter supporting both Gemini Developer API (`AIza...`)
 * and Vertex AI Express Mode (`AQ....`). When an `AQ.` key without a custom
 * base URL receives 403/404 from Vertex AI, it automatically falls back to
 * the Gemini Developer API endpoint and remembers that route. The key never
 * leaves the server.
 */
export function createGemini(config: ConnectorConfig): AIProvider {
    let useVertex = isVertexExpress(config);
    const canFallbackToDeveloperApi =
        useVertex && !config.baseUrl && config.apiKey.startsWith('AQ.');
    const models = [
        config.model,
        ...(config.fallbackModels ?? []).filter(
            (candidate, index, list) =>
                Boolean(candidate) &&
                candidate !== config.model &&
                list.indexOf(candidate) === index,
        ),
    ];

    const targetFor = (requestedModel: string, vertexMode: boolean) => {
        const base = (
            config.baseUrl ||
            (vertexMode
                ? 'https://aiplatform.googleapis.com'
                : 'https://generativelanguage.googleapis.com')
        ).replace(/\/$/, '');
        const model = vertexMode
            ? (VERTEX_MODEL_ALIASES[requestedModel] ?? requestedModel)
            : requestedModel;
        const endpoint = vertexMode
            ? `${base}/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent`
            : `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        return { endpoint, canDisableThinking: supportsThinkingBudget(model) };
    };

    return async ({
        system,
        user,
        maxTokens,
        responseMimeType,
        messages,
        responseSchema,
        minorLikely,
    }) => {
        const deadline = Date.now() + config.timeoutMs;
        const minFallbackBudget = Math.min(
            MIN_FALLBACK_BUDGET_MS,
            Math.floor(config.timeoutMs * 0.25),
        );
        const contents = messages?.length
            ? messages.map((message) => ({
                  role: message.role,
                  parts: [{ text: message.text }],
              }))
            : [{ role: 'user', parts: [{ text: user }] }];
        const wantJson = responseMimeType !== 'text/plain';
        const safetySettings = safetySettingsFor(minorLikely);

        const sendRequest = async (
            endpoint: string,
            includeThinking: boolean,
            includeSchema: boolean,
            signal: AbortSignal,
        ): Promise<Response> =>
            fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': config.apiKey,
                },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: system }] },
                    contents,
                    safetySettings,
                    generationConfig: {
                        maxOutputTokens: maxTokens,
                        temperature: 0.65,
                        ...(includeThinking
                            ? { thinkingConfig: { thinkingBudget: 0 } }
                            : {}),
                        ...(wantJson
                            ? {
                                  responseMimeType: 'application/json',
                                  ...(includeSchema && responseSchema
                                      ? { responseSchema }
                                      : {}),
                              }
                            : {}),
                    },
                }),
                signal,
            });

        const attempt = async (
            requestedModel: string,
            vertexMode: boolean,
            signal: AbortSignal,
        ) => {
            const { endpoint, canDisableThinking } = targetFor(
                requestedModel,
                vertexMode,
            );
            const useSchema = wantJson && Boolean(responseSchema);
            let response = await sendRequest(
                endpoint,
                canDisableThinking,
                useSchema,
                signal,
            );
            let detail = response.ok
                ? ''
                : await readErrorDetail(response, config.apiKey);
            if (
                !response.ok &&
                response.status === 400 &&
                (canDisableThinking || useSchema)
            ) {
                response = await sendRequest(endpoint, false, false, signal);
                detail = response.ok
                    ? ''
                    : await readErrorDetail(response, config.apiKey);
            }
            return { response, detail };
        };

        let lastError: Error | null = null;
        for (let index = 0; index < models.length; index++) {
            const requestedModel = models[index]!;
            const isLastModel = index === models.length - 1;
            const remainingMs = deadline - Date.now();
            if (index > 0 && remainingMs < minFallbackBudget) break;
            const attemptTimeoutMs = isLastModel
                ? Math.max(1, remainingMs)
                : Math.max(
                      1,
                      Math.min(remainingMs, Math.floor(config.timeoutMs * 0.6)),
                  );
            const controller = new AbortController();
            const timer = setTimeout(
                () => controller.abort(),
                attemptTimeoutMs,
            );
            try {
                let { response, detail } = await attempt(
                    requestedModel,
                    useVertex,
                    controller.signal,
                );
                if (
                    !response.ok &&
                    useVertex &&
                    canFallbackToDeveloperApi &&
                    (response.status === 403 || response.status === 404)
                ) {
                    const fallback = await attempt(
                        requestedModel,
                        false,
                        controller.signal,
                    );
                    if (
                        fallback.response.ok ||
                        (fallback.response.status !== 401 &&
                            fallback.response.status !== 403)
                    ) {
                        useVertex = false;
                        response = fallback.response;
                        detail = fallback.detail;
                    }
                }
                if (!response.ok) {
                    const error = new Error(
                        `provider status ${response.status}${detail ? `: ${detail}` : ''}`,
                    );
                    lastError = error;
                    if (
                        !isLastModel &&
                        RETRYABLE_MODEL_STATUSES.has(response.status)
                    ) {
                        continue;
                    }
                    throw error;
                }
                const data = (await response.json()) as {
                    candidates?: Array<{
                        finishReason?: string;
                        content?: {
                            parts?: Array<{ text?: string; thought?: boolean }>;
                        };
                    }>;
                };
                const candidate = data.candidates?.[0];
                const text = (candidate?.content?.parts ?? [])
                    .filter((part) => !part.thought)
                    .map((part) => part.text ?? '')
                    .join('');
                if (!text.trim()) {
                    const finishReason = candidate?.finishReason || 'unknown';
                    throw new Error(
                        `empty provider response (finishReason=${finishReason})`,
                    );
                }
                return text;
            } catch (error) {
                const err =
                    error instanceof Error ? error : new Error(String(error));
                lastError = err;
                const aborted =
                    controller.signal.aborted &&
                    !isLastModel &&
                    deadline - Date.now() >= minFallbackBudget;
                if (aborted) continue;
                throw err;
            } finally {
                clearTimeout(timer);
            }
        }
        throw lastError ?? new Error('provider request failed');
    };
}

/** Backward-compatible factory used by existing tests. */
export function createGeminiProvider(
    apiKey: string,
    model = 'gemini-flash-lite-latest',
    timeoutMs = 15000,
): AIProvider {
    return createGemini({ apiKey, model, timeoutMs });
}

export const GEMINI_DEFAULT_MODEL = 'gemini-flash-lite-latest';

export const geminiConnector: AIConnector = {
    id: 'gemini',
    defaultModel: GEMINI_DEFAULT_MODEL,
    requiresApiKey: true,
    create: (config) => createGemini(config),
};
