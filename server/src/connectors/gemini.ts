import type { AIConnector, AIProvider, ConnectorConfig } from './types.ts';

/** Google Gemini REST adapter. The key never leaves the server. */
export function createGemini(config: ConnectorConfig): AIProvider {
    const base = (
        config.baseUrl || 'https://generativelanguage.googleapis.com'
    ).replace(/\/$/, '');
    return async ({ system, user, maxTokens, responseMimeType }) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), config.timeoutMs);
        try {
            const response = await fetch(
                `${base}/v1beta/models/${encodeURIComponent(config.model)}:generateContent`,
                {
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
                },
            );
            if (!response.ok)
                throw new Error(`provider status ${response.status}`);
            const data = (await response.json()) as {
                candidates?: Array<{
                    content?: { parts?: Array<{ text?: string }> };
                }>;
            };
            const text = (data.candidates?.[0]?.content?.parts ?? [])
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
