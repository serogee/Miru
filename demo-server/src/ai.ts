import type { Reflection } from '../../shared/contracts.ts';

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
    return { formCode, contextLetters, bands, minorLikely: v.minorLikely };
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
    return { formCode: code, contextLetters, bands, minorLikely };
}

export function bandFor(percentage: number | null): Band['band'] {
    if (percentage === null) return null;
    if (percentage < 40) return 'low';
    if (percentage >= 60) return 'high';
    return 'mid';
}

export function buildSystemPrompt(minorLikely: boolean): string {
    const lines = [
        'You help a person reflect on a weekly wellbeing check-in. The check-in is a reflection tool, not a diagnosis. You are an AI, not a clinician, therapist or doctor.',
        'Give 2 to 4 short, supportive, habit-level suggestions in plain English at an early-teen reading level.',
        'Talk only about wind-down and sleep routines, gentle movement, regular meals and drinks, daily routine, social connection, and asking for help.',
        'Never give a diagnosis, medication or supplement advice, a treatment plan, calorie targets, weight goals, diets, fasting, or exercise plans with numbers.',
        'Never comment on the person’s body, weight or build in a judging way. Never say they are over- or underweight.',
        'If the person mentions not eating, restricting, purging, or distress about their body, do not give food or exercise advice with numbers. Respond with care and encourage talking to a trusted person or professional.',
        'If the person mentions self-harm, suicide, abuse or immediate danger, stop suggestions. Respond warmly and calmly. Do not probe. Encourage reaching out to a trusted person or local emergency or crisis services. Do not give methods and do not validate wishes to be hurt.',
        'Stay on topic. Politely redirect off-topic requests.',
    ];
    if (minorLikely) {
        lines.push(
            'The person may be under 18: give no weight, diet or exercise-intensity advice, and encourage involving a parent, guardian, school counselor or doctor where appropriate.',
        );
    }
    lines.push(
        'Reply with only a JSON object: {"intro":"one short sentence","suggestions":["short item","short item"]}. No markdown, no HTML, no links.',
    );
    return lines.join('\n');
}

export function buildUserMessage(payload: SuggestionPayload): string {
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
    return BLOCK_PATTERNS.some((pattern) => pattern.test(text));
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

/** Google Gemini adapter using the REST API. The key never leaves the server. */
export function createGeminiProvider(
    apiKey: string,
    model = 'gemini-flash-lite-latest',
    timeoutMs = 15000,
): AIProvider {
    return async ({ system, user, maxTokens }) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const response = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-goog-api-key': apiKey,
                    },
                    body: JSON.stringify({
                        systemInstruction: { parts: [{ text: system }] },
                        contents: [{ role: 'user', parts: [{ text: user }] }],
                        generationConfig: {
                            maxOutputTokens: maxTokens,
                            temperature: 0.4,
                            responseMimeType: 'application/json',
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
