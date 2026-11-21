import type { Reflection } from '../../../shared/contracts';
import { supabase } from './supabase';

export type Suggestions = {
    intro: string;
    suggestions: string[];
};

export type SuggestionResult =
    | ({ status: 'ok' } & Suggestions)
    | ({
          status: 'fallback';
          reason: 'unavailable' | 'blocked' | 'error';
      } & Suggestions)
    | { status: 'error'; message: string };

export type ReadyResult = Exclude<SuggestionResult, { status: 'error' }>;

export const REPORTED_MESSAGE = 'Thanks for letting us know.';

function bandFor(percentage: number | null): 'low' | 'mid' | 'high' | null {
    if (percentage === null) return null;
    if (percentage < 40) return 'low';
    if (percentage >= 60) return 'high';
    return 'mid';
}

/** Build the minimum agreed payload from a result. No personal data included. */
export function buildAiPayload(record: Reflection) {
    const formCode =
        record.result.code || record.result.weeklyCode || 'Partial';
    const years = record.result.body.ageAtMeasurementYears;
    return {
        formCode,
        contextLetters: record.result.contextDimensions
            .slice(0, 3)
            .map((d) => ({
                dimension: d.label,
                letter: d.letter || '?',
                meaning: d.meaning,
            })),
        bands: record.result.dimensions.map((d) => ({
            id: d.id,
            band: bandFor(d.percentage),
        })),
        minorLikely: years === null || years < 18,
    };
}

export async function requestSuggestions(
    record: Reflection,
): Promise<SuggestionResult> {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { status: 'error', message: 'Please sign in first.' };
    let response: Response;
    try {
        response = await fetch('/api/v1/ai/suggestions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(buildAiPayload(record)),
        });
    } catch {
        return {
            status: 'fallback',
            reason: 'unavailable',
            intro: 'Here are a few gentle ideas for your week.',
            suggestions: [
                'Try a short, steady wind-down before bed.',
                'Step outside for a few minutes if you can.',
                'Keep meals and drinks at regular times.',
                'Reach out to someone you trust if the week feels heavy.',
            ],
        };
    }
    if (!response.ok) {
        if (response.status === 401)
            return { status: 'error', message: 'Please sign in first.' };
        return {
            status: 'fallback',
            reason: 'error',
            intro: 'Here are a few gentle ideas for your week.',
            suggestions: [
                'Try a short, steady wind-down before bed.',
                'Step outside for a few minutes if you can.',
                'Keep meals and drinks at regular times.',
                'Reach out to someone you trust if the week feels heavy.',
            ],
        };
    }
    const value = (await response.json()) as SuggestionResult;
    return value;
}
