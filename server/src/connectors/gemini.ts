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
    return /^gemini-2\.5-/i.test(model);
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

    const targetFor = (vertexMode: boolean) => {
        const base = (
            config.baseUrl ||
            (vertexMode
                ? 'https://aiplatform.googleapis.com'
                : 'https://generativelanguage.googleapis.com')
        ).replace(/\/$/, '');
        const model = vertexMode
            ? (VERTEX_MODEL_ALIASES[config.model] ?? config.model)
            : config.model;
        const endpoint = vertexMode
            ? `${base}/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent`
            : `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        return { endpoint, canDisableThinking: supportsThinkingBudget(model) };
    };

    return async ({ system, user, maxTokens, responseMimeType }) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), config.timeoutMs);
        const sendRequest = async (
            endpoint: string,
            includeThinking: boolean,
        ): Promise<Response> =>
            fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': config.apiKey,
                },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: system }] },
                    contents: [{ role: 'user', parts: [{ text: user }] }],
                    generationConfig: {
                        maxOutputTokens: maxTokens,
                        temperature: 0.65,
                        ...(includeThinking
                            ? { thinkingConfig: { thinkingBudget: 0 } }
                            : {}),
                        ...(responseMimeType === 'text/plain'
                            ? {}
                            : { responseMimeType: 'application/json' }),
                    },
                }),
                signal: controller.signal,
            });
        const attempt = async (vertexMode: boolean) => {
            const { endpoint, canDisableThinking } = targetFor(vertexMode);
            let response = await sendRequest(endpoint, canDisableThinking);
            let detail = response.ok
                ? ''
                : await readErrorDetail(response, config.apiKey);
            if (!response.ok && response.status === 400 && canDisableThinking) {
                response = await sendRequest(endpoint, false);
                detail = response.ok
                    ? ''
                    : await readErrorDetail(response, config.apiKey);
            }
            return { response, detail };
        };
        try {
            let { response, detail } = await attempt(useVertex);
            if (
                !response.ok &&
                useVertex &&
                canFallbackToDeveloperApi &&
                (response.status === 403 || response.status === 404)
            ) {
                const fallback = await attempt(false);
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
                throw new Error(
                    `provider status ${response.status}${detail ? `: ${detail}` : ''}`,
                );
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
        } finally {
            clearTimeout(timer);
        }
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
