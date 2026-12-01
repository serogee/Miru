import { GEMINI_DEFAULT_MODEL, geminiConnector } from './gemini.ts';
import { stubConnector } from './stub.ts';
import type { AIConnector, AIProvider } from './types.ts';

const connectors = new Map<string, AIConnector>([
    [geminiConnector.id, geminiConnector],
    [stubConnector.id, stubConnector],
]);

export const DEFAULT_CONNECTOR = geminiConnector.id;
export const DEFAULT_MODEL = GEMINI_DEFAULT_MODEL;
export const DEFAULT_TIMEOUT_MS = 15000;

export function connectorIds(): string[] {
    return [...connectors.keys()];
}

/** Register an extra adapter; returns a cleanup function (useful in tests). */
export function registerConnector(connector: AIConnector): () => void {
    connectors.set(connector.id, connector);
    return () => {
        if (connectors.get(connector.id) === connector)
            connectors.delete(connector.id);
    };
}

function timeoutFrom(value: string | undefined): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_TIMEOUT_MS;
}

function fallbackModelsFrom(
    value: string | undefined,
    primaryModel: string,
): string[] {
    if (!value) return [];
    const seen = new Set<string>([primaryModel]);
    const models: string[] = [];
    for (const part of value.split(',')) {
        const trimmed = part.trim();
        if (!trimmed || seen.has(trimmed)) continue;
        seen.add(trimmed);
        models.push(trimmed);
    }
    return models;
}

/**
 * Build the active provider from server-only env.
 * - Unknown connector id fails loudly at startup.
 * - Zero-key connectors (such as stub) initialize without AI_API_KEY.
 * - Keyed connectors without AI_API_KEY fall back to static content unless
 *   strict mode is requested.
 * - Model defaults come from the connector itself so a non-Gemini connector
 *   never accidentally inherits a Gemini model id.
 */
export function createProviderFromEnv(
    env: NodeJS.ProcessEnv = process.env,
): AIProvider | undefined {
    const id = env.AI_CONNECTOR || DEFAULT_CONNECTOR;
    const connector = connectors.get(id);
    if (!connector)
        throw new Error(
            `Unknown AI_CONNECTOR "${id}". Available: ${connectorIds().join(', ')}.`,
        );
    const requiresApiKey = connector.requiresApiKey ?? true;
    const apiKey = env.AI_API_KEY || '';
    if (requiresApiKey && !apiKey) return undefined;
    const model = env.AI_MODEL || connector.defaultModel;
    if (!model)
        throw new Error(
            `AI_MODEL is required for AI_CONNECTOR "${id}" (no default model is configured).`,
        );
    const fallbackModels = fallbackModelsFrom(env.AI_FALLBACK_MODELS, model);
    return connector.create({
        apiKey,
        model,
        ...(fallbackModels.length ? { fallbackModels } : {}),
        timeoutMs: timeoutFrom(env.AI_TIMEOUT_MS),
        ...(env.AI_BASE_URL ? { baseUrl: env.AI_BASE_URL } : {}),
    });
}
