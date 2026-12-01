import type { AIProvider } from '../ai.ts';

export type { AIProvider } from '../ai.ts';

/** Everything a connector needs to talk to its vendor. No app logic lives here. */
export type ConnectorConfig = {
    apiKey: string;
    model: string;
    fallbackModels?: string[];
    timeoutMs: number;
    baseUrl?: string;
};

/**
 * A connector translates the vendor-neutral AIProvider call into one vendor's
 * HTTP shape and back. Prompts, guardrails and validators stay in ai.ts.
 */
export type AIConnector = {
    id: string;
    /** Connector-specific default model; avoids inheriting another vendor's default. */
    defaultModel?: string;
    /** Whether AI_API_KEY is required before creating a provider. Defaults to true. */
    requiresApiKey?: boolean;
    create(config: ConnectorConfig): AIProvider;
};
