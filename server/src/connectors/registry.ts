import { geminiConnector } from './gemini.ts';
import type { AIConnector, AIProvider } from './types.ts';

const connectors = new Map<string, AIConnector>([
    [geminiConnector.id, geminiConnector],
]);

export const DEFAULT_CONNECTOR = geminiConnector.id;
export const DEFAULT_MODEL = 'gemini-flash-lite-latest';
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

/**
 * Build the active provider from server-only env. Missing key means the app
 * falls back to static content, exactly as before. An unknown connector id is
 * a configuration error and fails loudly at startup.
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
    const apiKey = env.AI_API_KEY;
    if (!apiKey) return undefined;
    return connector.create({
        apiKey,
        model: env.AI_MODEL || DEFAULT_MODEL,
        timeoutMs: timeoutFrom(env.AI_TIMEOUT_MS),
        ...(env.AI_BASE_URL ? { baseUrl: env.AI_BASE_URL } : {}),
    });
}
