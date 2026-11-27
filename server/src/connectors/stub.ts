import type { AIConnector, AIProvider, ConnectorConfig } from './types.ts';
import { CLASSIFICATIONS, personaFor } from '../mimu-context.ts';

function extractCode(userPrompt: string): string | null {
    const match = userPrompt.match(/This week's form:\s*([A-Za-z0-9-]+)/);
    return match ? match[1]! : null;
}

function stubSuggestions(code: string | null): string {
    const { code: resolved, state, persona } = personaFor(code);
    if (state === 'classified' && resolved && CLASSIFICATIONS[resolved]) {
        return JSON.stringify({
            intro: `As ${persona.name}, here are a few gentle ideas for your week.`,
            suggestions: [
                'Keep a calm, steady wind-down before sleep tonight.',
                'Step outside for a brief breath of fresh air when you can.',
                'Check in with a friend or someone you trust this week.',
            ],
        });
    }
    if (state === 'partial') {
        return JSON.stringify({
            intro: 'Thanks for sharing part of your week — here are a few gentle ideas.',
            suggestions: [
                'Give yourself a quiet pause before bed tonight.',
                'Keep regular meals and a glass of water nearby.',
                'Reach out to someone you trust if the week feels heavy.',
            ],
        });
    }
    return JSON.stringify({
        intro: 'Here are a few gentle ideas whenever you want to check in.',
        suggestions: [
            'Take a quiet moment to unwind before sleep.',
            'Step outside for a short, unhurried break.',
            'Try the short weekly check-in whenever it feels comfortable.',
        ],
    });
}

function stubChatReply(userPrompt: string): string {
    const code = extractCode(userPrompt);
    const { code: resolved, state, persona } = personaFor(code);
    const lastUserMatch = [...userPrompt.matchAll(/^User:\s*(.+)$/gm)].at(-1);
    const question = (lastUserMatch?.[1] ?? '').toLowerCase();
    const asksIdentity =
        /\b(who are you|what mimu|what form|my result|my form|what am i)\b/i.test(
            question,
        );
    if (state === 'classified' && resolved && CLASSIFICATIONS[resolved]) {
        if (asksIdentity) {
            return `I am ${persona.name} (${resolved}), reflecting ${persona.traits.join(', ').toLowerCase()} for your week. It is one of sixteen Mimu reflections from your check-in, not a fixed label or diagnosis.`;
        }
        return `As ${persona.name}, I would keep things gentle this week. Try one small, steady habit like a calm wind-down or a short breath outside, and go at your own pace.`;
    }
    if (state === 'partial') {
        return 'Your check-in is partial this week, so there is no single Mimu form yet. A gentle pause, steady meals, or talking with someone you trust can still be a kind place to start.';
    }
    return 'I am Mimu, your small blue slime companion. Whenever you feel ready, you can try the short weekly check-in on the Check-in page for ideas shaped around your week.';
}

/** Deterministic zero-key adapter for local demos and automated tests. */
export function createStubProvider(
    _config?: Partial<ConnectorConfig>,
): AIProvider {
    return async ({ user, responseMimeType }) => {
        if (responseMimeType === 'text/plain') return stubChatReply(user);
        return stubSuggestions(extractCode(user));
    };
}

export const stubConnector: AIConnector = {
    id: 'stub',
    defaultModel: 'stub-v1',
    requiresApiKey: false,
    create: (config) => createStubProvider(config),
};
