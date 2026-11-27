import type { AIConnector, AIProvider, ConnectorConfig } from './types.ts';

const VERTEX_MODEL_ALIASES: Record<string, string> = {
    'gemini-flash-lite-latest': 'gemini-2.5-flash-lite',
    'gemini-flash-latest': 'gemini-2.5-flash',
};

function isVertexExpress(config: ConnectorConfig): boolean {
    return (
        config.apiKey.startsWith('AQ.') ||
        Boolean(config.baseUrl?.includes('aiplatform.googleapis.com'))
    );
}

/**
 * Google Gemini REST adapter supporting both Gemini Developer API (`AIza...`)
 * and Vertex AI Express Mode (`AQ....`). The key never leaves the server.
 */
export function createGemini(config: ConnectorConfig): AIProvider {
    const vertex = isVertexExpress(config);
    const base = (
        config.baseUrl ||
        (vertex
            ? 'https://aiplatform.googleapis.com'
            : 'https://generativelanguage.googleapis.com')
    ).replace(/\/$/, '');
    const model = vertex
        ? (VERTEX_MODEL_ALIASES[config.model] ?? config.model)
        : config.model;
    const endpoint = vertex
        ? `${base}/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent`
        : `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    return async ({ system, user, maxTokens, responseMimeType }) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), config.timeoutMs);
        try {
            const response = await fetch(endpoint, {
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
                        temperature: 0.4,
                        ...(responseMimeType === 'text/plain'
                            ? {}
                            : { responseMimeType: 'application/json' }),
                    },
                }),
                signal: controller.signal,
            });
            if (!response.ok)
                throw new Error(`provider status ${response.status}`);
            const data = (await response.json()) as {
                candidates?: Array<{
                    content?: {
                        parts?: Array<{ text?: string; thought?: boolean }>;
                    };
                }>;
            };
            const text = (data.candidates?.[0]?.content?.parts ?? [])
                .filter((part) => !part.thought)
                .map((part) => part.text ?? '')
                .join('');
            if (!text.trim()) throw new Error('empty provider response');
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
