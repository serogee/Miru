import type { AIConnector, AIProvider, ConnectorConfig } from './types.ts';
import { CLASSIFICATIONS, personaFor } from '../mimu-context.ts';

function extractCode(userPrompt: string): string | null {
    const match = userPrompt.match(
        /(?:Today's check-in|Past entry's|This week's|Past week's) form:\s*([A-Za-z0-9-]+)/,
    );
    return match ? match[1]! : null;
}

function stubSuggestions(userPrompt: string): string {
    const code = extractCode(userPrompt);
    const { code: resolved, state, persona } = personaFor(code);
    const lowRest = /\brest low\b/i.test(userPrompt);
    const highPressure = /\bpressure high\b/i.test(userPrompt);
    const lowEnergy = /\benergy low\b/i.test(userPrompt);
    const interruptedFood = /Food & drinks I\b/i.test(userPrompt);
    const hardMovement = /Movement H\b/i.test(userPrompt);

    const picked: string[] = [];
    if (lowRest)
        picked.push('Give yourself a calm, screen-free pause before sleep.');
    if (highPressure)
        picked.push('Step away for three slow breaths when things feel tight.');
    if (lowEnergy)
        picked.push('Keep tonight low-effort so your battery can refill.');
    if (interruptedFood)
        picked.push('Keep a glass of water and an easy snack nearby.');
    if (hardMovement)
        picked.push('Try a gentle two-minute stretch or step outside.');
    if (picked.length < 3)
        picked.push(
            'Check in with a friend or someone you trust when things feel heavy.',
        );
    if (picked.length < 3)
        picked.push('Keep a gentle wind-down cue you enjoy before bed.');
    if (picked.length < 3)
        picked.push('Protect one quiet pocket of time just for yourself.');
    const suggestions = picked.slice(0, 3);

    if (state === 'classified' && resolved && CLASSIFICATIONS[resolved]) {
        return JSON.stringify({
            intro: `I’m ${persona.name}, and I picked a few ideas for your check-in.`,
            suggestions,
        });
    }
    if (state === 'partial') {
        return JSON.stringify({
            intro: 'Thanks for sharing part of your check-in with me — here are a few gentle ideas.',
            suggestions,
        });
    }
    return JSON.stringify({
        intro: 'I’m right here whenever you feel ready to check in.',
        suggestions: [
            'Take a quiet moment to unwind before sleep.',
            'Step outside for a short, unhurried break.',
            'Try the short check-in whenever it feels comfortable.',
        ],
    });
}

function stubChatReply(userPrompt: string): string {
    const code = extractCode(userPrompt);
    const { code: resolved, state, persona } = personaFor(code);
    const lastUserMatch = [...userPrompt.matchAll(/^User:\s*(.+)$/gm)].at(-1);
    const question = (lastUserMatch?.[1] ?? '').toLowerCase();
    const asksIdentity =
        /\b(who are you|what mimu|what form|my result|my form|what am i|mean)\b/i.test(
            question,
        );
    const asksSleep =
        /\b(sleep|rest|bed|wind[- ]?down|tired|night|nap)\b/i.test(question);
    const asksStress =
        /\b(stress|tense|overwhelm|heavy|anxious|worry|calm)\b/i.test(question);
    const asksMove = /\b(walk|move|stretch|outside|air|body)\b/i.test(question);
    const asksFood = /\b(eat|meal|food|water|drink|hydrat)\b/i.test(question);
    const asksMore = /\btell me more about\b/i.test(question);

    if (state === 'classified' && resolved && CLASSIFICATIONS[resolved]) {
        if (asksIdentity) {
            return `I am ${persona.name} (${resolved}), reflecting ${persona.traits.join(', ').toLowerCase()} across your past 7 days. It is one of sixteen Mimu reflections from your check-in, not a fixed label or diagnosis.`;
        }
        if (asksSleep) {
            return `As ${persona.name}, I would keep bedtime gentle and unhurried. Try dimming lights or putting your phone down a little earlier so your mind gets a quiet cue to rest.`;
        }
        if (asksStress) {
            return `As ${persona.name}, let us keep things small right now. A few slow breaths, a quiet pause away from screens, or texting someone you trust can lighten the load.`;
        }
        if (asksMove) {
            return `As ${persona.name}, even a few minutes of unhurried stretching or stepping outside for fresh air counts. Go at whatever pace feels kind today.`;
        }
        if (asksFood) {
            return `As ${persona.name}, keeping a glass of water nearby and aiming for steady, ordinary meal times can quietly support your energy.`;
        }
        if (asksMore) {
            return `As ${persona.name}, picking one tiny, low-effort habit that fits your day works best. Keep it gentle and notice how your past 7 days feel without forcing big changes.`;
        }
        return `As ${persona.name}, I would keep things gentle right now. Try one small, steady habit like a calm wind-down or a short breath outside, and go at your own pace.`;
    }
    if (state === 'partial') {
        if (asksSleep) {
            return 'Even with a partial check-in, a calm 10-minute wind-down before bed is a gentle place to start. Keep tonight unhurried.';
        }
        return 'Your check-in is partial, so there is no single Mimu form yet. A gentle pause, steady meals, or talking with someone you trust can still be a kind place to start.';
    }
    return 'I am Mimu, your small blue slime companion. Whenever you feel ready, you can try the short check-in on the Check-in page for ideas shaped around your past 7 days.';
}

/** Deterministic zero-key adapter for local demos and automated tests. */
export function createStubProvider(
    _config?: Partial<ConnectorConfig>,
): AIProvider {
    return async ({ user, responseMimeType }) => {
        if (responseMimeType === 'text/plain') return stubChatReply(user);
        return stubSuggestions(user);
    };
}

export const stubConnector: AIConnector = {
    id: 'stub',
    defaultModel: 'stub-v1',
    requiresApiKey: false,
    create: (config) => createStubProvider(config),
};
