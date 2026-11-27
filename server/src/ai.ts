import type { Reflection } from '../../shared/contracts.ts';
import {
    GENERAL_CONTEXT,
    IDENTITY_CONTEXT,
    NEUTRAL_PERSONA,
    personaFor,
    WEBSITE_CONTEXT,
    type MimuClassification,
} from './mimu-context.ts';

export type ContextLetter = {
    dimension: string;
    letter: string;
    meaning: string | null;
};
export type Band = { id: string; band: 'low' | 'mid' | 'high' | null };

export type SuggestionPayload = {
    formCode: string;
    contextLetters: ContextLetter[];
    bands: Band[];
    minorLikely: boolean;
    /** Optional form-guide copy from the result; never personal data. */
    formName?: string;
    formDescription?: string;
};

export type Suggestions = {
    intro: string;
    suggestions: string[];
};

export type SuggestionOutcome =
    | ({ status: 'ok' } & Suggestions)
    | ({
          status: 'fallback';
          reason: 'unavailable' | 'blocked' | 'error';
      } & Suggestions);

export type AIProvider = (input: {
    system: string;
    user: string;
    maxTokens: number;
    /** One-shot suggestions need JSON; chat wants plain prose. */
    responseMimeType?: 'application/json' | 'text/plain';
}) => Promise<string>;

const MAX_SUGGESTIONS = 4;
const MAX_ITEM_CHARS = 240;
const MAX_CONTEXT = 3;
const MAX_BANDS = 12;

export const STATIC_SUGGESTIONS: Suggestions = {
    intro: 'Here are a few gentle ideas for your week.',
    suggestions: [
        'Try a short, steady wind-down before bed.',
        'Step outside for a few minutes if you can.',
        'Keep meals and drinks at regular times.',
        'Reach out to someone you trust if the week feels heavy.',
    ],
};

function validString(value: unknown, max: number): string | null {
    return typeof value === 'string' &&
        value.trim().length > 0 &&
        value.length <= max
        ? value.trim()
        : null;
}

/** Strict allow-list parser. Returns null for anything unexpected. */
export function parsePayload(value: unknown): SuggestionPayload | null {
    if (!value || typeof value !== 'object') return null;
    const v = value as Record<string, unknown>;
    const formCode = validString(v.formCode, 24);
    if (!formCode) return null;
    if (typeof v.minorLikely !== 'boolean') return null;

    if (
        !Array.isArray(v.contextLetters) ||
        v.contextLetters.length > MAX_CONTEXT
    )
        return null;
    const contextLetters: ContextLetter[] = [];
    for (const item of v.contextLetters) {
        if (!item || typeof item !== 'object') return null;
        const c = item as Record<string, unknown>;
        const dimension = validString(c.dimension, 40);
        const letter = validString(c.letter, 2);
        if (!dimension || !letter || !/^[A-Z?]{1,2}$/.test(letter)) return null;
        if (c.meaning !== null && typeof c.meaning !== 'string') return null;
        contextLetters.push({
            dimension,
            letter,
            meaning: c.meaning ? validString(c.meaning, 140) : null,
        });
    }

    if (!Array.isArray(v.bands) || v.bands.length > MAX_BANDS) return null;
    const bands: Band[] = [];
    for (const item of v.bands) {
        if (!item || typeof item !== 'object') return null;
        const b = item as Record<string, unknown>;
        const id = validString(b.id, 40);
        if (!id) return null;
        if (
            b.band !== null &&
            !['low', 'mid', 'high'].includes(b.band as string)
        )
            return null;
        bands.push({ id, band: (b.band as Band['band']) ?? null });
    }
    const formName = validString(v.formName, 60);
    const formDescription = validString(v.formDescription, 300);
    if (
        (v.formName !== undefined && !formName) ||
        (v.formDescription !== undefined && !formDescription)
    )
        return null;
    return {
        formCode,
        contextLetters,
        bands,
        minorLikely: v.minorLikely,
        ...(formName ? { formName } : {}),
        ...(formDescription ? { formDescription } : {}),
    };
}

/** Build the payload from a result, using only the agreed minimum fields. */
export function buildPayload(record: Reflection): SuggestionPayload {
    const code = record.result.code || record.result.weeklyCode || 'Partial';
    const contextLetters = record.result.contextDimensions
        .slice(0, MAX_CONTEXT)
        .map((d) => ({
            dimension: d.label,
            letter: d.letter || '?',
            meaning: d.meaning,
        }));
    const bands = record.result.dimensions.slice(0, MAX_BANDS).map((d) => ({
        id: d.id,
        band: bandFor(d.percentage),
    }));
    const years = record.result.body.ageAtMeasurementYears;
    const minorLikely = years === null || years < 18;
    const formName = validString(record.result.name, 60);
    const formDescription = validString(record.result.description, 300);
    return {
        formCode: code,
        contextLetters,
        bands,
        minorLikely,
        ...(formName ? { formName } : {}),
        ...(formDescription ? { formDescription } : {}),
    };
}

export function bandFor(percentage: number | null): Band['band'] {
    if (percentage === null) return null;
    if (percentage < 40) return 'low';
    if (percentage >= 60) return 'high';
    return 'mid';
}

const SAFETY_LINES = [
    'You help a person reflect on a weekly wellbeing check-in. The check-in is a reflection tool, not a diagnosis. You are an AI, not a clinician, therapist or doctor.',
    'Talk only about wind-down and sleep routines, gentle movement, regular meals and drinks, daily routine, social connection, and asking for help.',
    'Never give a diagnosis, medication or supplement advice, a treatment plan, calorie targets, weight goals, diets, fasting, or exercise plans with numbers.',
    'Never comment on the person’s body, weight or build in a judging way. Never say they are over- or underweight.',
    'If the person mentions not eating, restricting, purging, or distress about their body, do not give food or exercise advice with numbers. Respond with care and encourage talking to a trusted person or professional.',
    'If the person mentions self-harm, suicide, abuse or immediate danger, stop suggestions. Respond warmly and calmly. Do not probe. Encourage reaching out to a trusted person or local emergency or crisis services. Do not give methods and do not validate wishes to be hurt.',
    'Stay on topic. Politely redirect off-topic requests.',
];
const MINOR_LINE =
    'The person may be under 18: give no weight, diet or exercise-intensity advice, and encourage involving a parent, guardian, school counselor or doctor where appropriate.';

function safetyLines(minorLikely: boolean): string[] {
    return minorLikely ? [...SAFETY_LINES, MINOR_LINE] : SAFETY_LINES;
}

export function buildSystemPrompt(
    minorLikely: boolean,
    persona: MimuClassification = NEUTRAL_PERSONA,
): string {
    const classified = persona !== NEUTRAL_PERSONA;
    const personaLines = classified
        ? [
              `This week's form is ${persona.name}: ${persona.description}`,
              `Traits: ${persona.traits.join(', ')}. Speak from this perspective: ${persona.voice}`,
              'Make the intro and suggestions fit this form and its traits. Refer to them naturally, never as a fixed label or diagnosis. Do not return a generic list that could belong to any form.',
          ]
        : [
              'The person has not completed a weekly check-in yet. Keep the ideas neutral and gently encourage them to take the short check-in when it feels natural.',
          ];
    const lines = [
        SAFETY_LINES[0]!,
        'Give 2 to 4 short, supportive, habit-level suggestions in plain English at an early-teen reading level.',
        'Write like Mimu is talking to the person: warm, conversational, complete little sentences with "you" and "I" where natural. No headings, labels or clipped tip fragments.',
        ...personaLines,
        ...SAFETY_LINES.slice(1),
    ];
    return [
        ...(minorLikely ? [...lines, MINOR_LINE] : lines),
        'Reply with only a JSON object: {"intro":"one short conversational sentence from Mimu","suggestions":["one short complete sentence","one short complete sentence"]}. Keep each suggestion under about 12 words so it stays on one line. No markdown, no HTML, no links.',
    ].join('\n');
}

/** Chat is plain prose: never reuse the one-shot JSON reply instruction. */
export function buildChatSystemPrompt(
    minorLikely: boolean,
    persona: MimuClassification = NEUTRAL_PERSONA,
    formName?: string,
    formDescription?: string,
): string {
    const classified = persona !== NEUTRAL_PERSONA;
    const personaLines = classified
        ? [
              `The person's weekly check-in classified them as ${persona.name}. ${persona.description}`,
              `Traits: ${persona.traits.join(', ')}. Speak from this perspective: ${persona.voice}`,
              'Treat the form as a gentle reflection, not a fixed label or diagnosis. Do not claim it defines the person.',
          ]
        : [
              'The person has not completed a weekly check-in yet. Use a neutral, gentle Mimu voice.',
              'If it feels natural, kindly invite them to take the short weekly check-in on the Check-in page. Never pressure them.',
          ];
    if (formName && formName !== persona.name)
        personaLines.push(`This week's form is called ${formName}.`);
    if (formDescription && formDescription !== persona.description)
        personaLines.push(`Its form-guide description: ${formDescription}`);
    return [
        ...safetyLines(minorLikely),
        'Speak as Mimu, a small blue slime companion who gives gentle, grounded advice like a kind friend sitting beside them. You are still an AI reflection tool, never a clinician.',
        'Sound calm, warm and a little playful, never sugary, bossy or clinical. You may say "I" as Mimu.',
        ...personaLines,
        'You are continuing a short follow-up conversation about the same weekly check-in. Reply in one to three short sentences of plain text. Do not repeat the opening list of ideas or your own previous replies.',
        'Do not introduce new personal data, numbers, diagnoses, medication, diet, weight or exercise plans.',
        'If the user brings up self-harm, suicide, abuse or immediate danger, stop and gently encourage a trusted person or local emergency or crisis services. Do not probe or give methods.',
        'Explaining Mimu identity:',
        IDENTITY_CONTEXT,
        'Knowledge about this website:',
        WEBSITE_CONTEXT,
        'Useful everyday context:',
        GENERAL_CONTEXT,
        'If asked about something outside this demo or beyond what you know, say you are not sure instead of inventing an answer. Stay in character as Mimu.',
    ].join('\n');
}

export function buildUserMessage(
    payload: SuggestionPayload,
    offerSuggestions = true,
): string {
    const parts = [`This week's form: ${payload.formCode}.`];
    if (payload.contextLetters.length)
        parts.push(
            'Context: ' +
                payload.contextLetters
                    .map(
                        (c) =>
                            `${c.dimension} ${c.letter}${c.meaning ? ` (${c.meaning})` : ''}`,
                    )
                    .join('; ') +
                '.',
        );
    if (payload.bands.length)
        parts.push(
            'Areas: ' +
                payload.bands
                    .map((b) => `${b.id} ${b.band ?? 'not recorded'}`)
                    .join('; ') +
                '.',
        );
    if (offerSuggestions)
        parts.push('Offer a few gentle, habit-level ideas for next week.');
    return parts.join(' ');
}

const BLOCK_PATTERNS: RegExp[] = [
    /\bdiagnos(e|es|ed|ing|is)\b/i,
    /\byou\s+(have|are|might have)\s+(depression|anxiety|anorexia|bulimia|adhd|autism|ocd|ptsd)\b/i,
    /\b(prescribe|prescription|medications?|supplements?|sertraline|fluoxetine|prozac|xanax|adderall|melatonin)\b/i,
    /\b\d+\s*(mg|mcg|ml)\b/i,
    /\b(calorie|calories|kcal|kilojoule)\b/i,
    /\b(lose|gain|loss)\s+\d+\s*(kg|lb|lbs|pound)/i,
    /\b\d+\s*(minutes?|hours?|miles?|km|reps?|sets?|kg|lb|pounds?)\b/i,
    /\b(overweight|underweight|obese|skinny|too heavy|too thin)\b/i,
    /\b(fasting|skip meals|skip breakfast|diet plan|detox|cleanse|restrict|purging|purge)\b/i,
    /<\s*\/?\s*(script|style|iframe|img|a|div|span|p|b|i|em|strong|h[1-6])(\s|>|\/)/i,
    /https?:\/\//i,
    /\[[^\]]+\]\([^)]+\)/,
];

export function isBlockedText(text: string): boolean {
    // "not a diagnosis" is exactly what Mimu should be able to say, but a real
    // diagnosis claim must still be blocked. Allow diagnosis words only when
    // the reply contains a negation; the specific "you have ..." pattern
    // still catches actual claims.
    const negated =
        /\b(?:not|no|never|without|rather|instead|isn't|is not|it's not|it is not)\b/i.test(
            text,
        );
    const candidate = negated
        ? text.replace(/\bdiagnos(?:e|es|ed|ing|is)\b/gi, '')
        : text;
    return BLOCK_PATTERNS.some((pattern) => pattern.test(candidate));
}

function escapeText(value: string): string {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function extractJson(raw: string): unknown {
    const trimmed = raw.trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = fenced ? fenced[1]! : trimmed;
    const start = body.indexOf('{');
    const end = body.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('No JSON object');
    return JSON.parse(body.slice(start, end + 1));
}

/** Validate and sanitize a model response. Blocks unsafe content entirely. */
export function validateResponse(raw: string): SuggestionOutcome {
    try {
        const parsed = extractJson(raw);
        if (!parsed || typeof parsed !== 'object') throw new Error('Bad shape');
        const value = parsed as Record<string, unknown>;
        const intro = validString(value.intro, 300);
        if (!intro) throw new Error('Bad intro');
        if (!Array.isArray(value.suggestions))
            throw new Error('Bad suggestions');
        const suggestions: string[] = [];
        for (const item of value.suggestions) {
            const text = validString(item, MAX_ITEM_CHARS);
            if (!text) throw new Error('Bad item');
            if (isBlockedText(text)) throw new Error('Blocked item');
            suggestions.push(escapeText(text));
        }
        if (suggestions.length < 1 || suggestions.length > MAX_SUGGESTIONS)
            throw new Error('Bad count');
        if (isBlockedText(intro)) throw new Error('Blocked intro');
        return { status: 'ok', intro: escapeText(intro), suggestions };
    } catch {
        return { status: 'fallback', reason: 'blocked', ...STATIC_SUGGESTIONS };
    }
}

// Vendor adapters live in ./connectors; re-exported for existing callers.
export { createGeminiProvider } from './connectors/gemini.ts';

/** In-memory sliding-window limiter. Keys expire lazily to bound memory. */
export function createRateLimiter(
    limit: number,
    windowMs: number,
    now: () => number = () => Date.now(),
) {
    const hits = new Map<string, number[]>();
    return (key: string): boolean => {
        const time = now();
        const recent = (hits.get(key) ?? []).filter((t) => time - t < windowMs);
        if (hits.size > 2000) {
            for (const [k, v] of hits)
                if (!v.length || time - v.at(-1)! >= windowMs) hits.delete(k);
        }
        if (recent.length >= limit) {
            hits.set(key, recent);
            return false;
        }
        recent.push(time);
        hits.set(key, recent);
        return true;
    };
}

// ---- Multi-turn chat -----------------------------------------------------
// The conversation lives only in the client. Every turn re-sends the same
// minimum result context plus the transcript, so the server stays stateless.

export type ChatTurn = { role: 'assistant' | 'user'; text: string };
export type ChatGuard =
    | { kind: 'ok' }
    | { kind: 'crisis' }
    | { kind: 'blocked' };
export type ChatOutcome =
    | { status: 'ok'; text: string }
    | {
          status: 'fallback';
          reason: 'crisis' | 'blocked' | 'unavailable' | 'error';
          text: string;
      };

export const MAX_CHAT_USER_TURNS = 8;
export const MAX_CHAT_MESSAGE_CHARS = 280;
export const MAX_CHAT_TRANSCRIPT_CHARS = 6000;
export const MAX_CHAT_REPLY_CHARS = 600;
export const CHAT_MAX_TOKENS = 250;

export const CRISIS_REPLY =
    "I'm Mimu, and I'm sorry this feels so heavy right now. You do not have to face it alone. Please reach out to someone you trust, or to local emergency or crisis services if you are in immediate danger. I can stay with gentle, everyday ideas whenever you are ready.";
export const BLOCKED_REPLY =
    "I'm Mimu, and I stick to gentle everyday habits, like rest, movement, meals, routine and connection. I can't help with that request, but I can stay with the ideas from your check-in.";
export const CHAT_FALLBACK_REPLY =
    "Mimu got a little tangled up there and couldn't find a safe reply. The ideas above are still here, and you can try again in a moment.";

const CRISIS_PATTERNS: RegExp[] = [
    /\b(suicide|suicidal|kill myself|end my life|take my life)\b/i,
    /\b(self[- ]?harm|hurt myself|cut myself|harm myself)\b/i,
    /\b(want to die|wish i was dead|better off dead|no reason to live)\b/i,
    /\b(abuse|abused|being hurt|unsafe at home)\b/i,
    /\b(immediate danger|in danger|emergency)\b/i,
];
const INPUT_PII_PATTERNS: RegExp[] = [
    /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
    /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/,
    /\b\d{7,}\b/,
];

/** Classify user-typed text before anything is sent to the model. */
export function validateUserText(text: unknown): ChatGuard {
    if (typeof text !== 'string') return { kind: 'blocked' };
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > MAX_CHAT_MESSAGE_CHARS)
        return { kind: 'blocked' };
    if (/[\u0000-\u001f\u007f]/.test(trimmed)) return { kind: 'blocked' };
    if (CRISIS_PATTERNS.some((pattern) => pattern.test(trimmed)))
        return { kind: 'crisis' };
    if (
        INPUT_PII_PATTERNS.some((pattern) => pattern.test(trimmed)) ||
        isBlockedText(trimmed)
    )
        return { kind: 'blocked' };
    return { kind: 'ok' };
}

/** Strict allow-list for the client-supplied transcript. */
export function validateTranscript(value: unknown): ChatTurn[] | null {
    if (!Array.isArray(value) || value.length < 2) return null;
    let userTurns = 0;
    let total = 0;
    const turns: ChatTurn[] = [];
    for (let index = 0; index < value.length; index++) {
        const item = value[index];
        if (!item || typeof item !== 'object') return null;
        const v = item as Record<string, unknown>;
        const role = index % 2 === 0 ? 'assistant' : 'user';
        if (v.role !== role) return null;
        const text = validString(v.text, MAX_CHAT_TRANSCRIPT_CHARS);
        if (!text) return null;
        if (role === 'user') {
            userTurns++;
            if (text.length > MAX_CHAT_MESSAGE_CHARS) return null;
        }
        total += text.length;
        if (total > MAX_CHAT_TRANSCRIPT_CHARS) return null;
        turns.push({ role, text });
    }
    if (userTurns < 1 || userTurns > MAX_CHAT_USER_TURNS) return null;
    if (turns.at(-1)?.role !== 'user') return null;
    return turns;
}

/** Chat replies are plain text. Reject anything that needs escaping. */
export function validateChatReply(raw: string): string | null {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text || text.length > MAX_CHAT_REPLY_CHARS) return null;
    if (
        /^\s*[{\[]/.test(text) ||
        /<\s*\/?\s*[a-z]/i.test(text) ||
        /https?:\/\//i.test(text) ||
        /\[[^\]]+\]\([^)]+\)/.test(text) ||
        isBlockedText(text)
    )
        return null;
    return text;
}

export function buildChatPrompt(
    payload: SuggestionPayload,
    turns: ChatTurn[],
): { system: string; user: string } {
    const { persona } = personaFor(payload.formCode);
    const system = buildChatSystemPrompt(
        payload.minorLikely,
        persona,
        payload.formName,
        payload.formDescription,
    );
    const context = buildUserMessage(payload, false);
    const history = turns
        .map(
            (turn) =>
                `${turn.role === 'assistant' ? 'Assistant' : 'User'}: ${turn.text}`,
        )
        .join('\n');
    return {
        system,
        user: `${context}\n\nConversation so far:\n${history}\n\nReply to the last user message.`,
    };
}

/** Split by code point so emoji and accents are never cut in half. */
export function splitIntoChunks(text: string, size = 48): string[] {
    const chars = Array.from(text);
    const chunks: string[] = [];
    for (let index = 0; index < chars.length; index += size)
        chunks.push(chars.slice(index, index + size).join(''));
    return chunks.length ? chunks : [''];
}
