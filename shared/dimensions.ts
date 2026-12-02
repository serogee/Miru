/**
 * Core Mimu dimensions keep one reading direction across releases: the
 * higher end of the legacy percentage scale points to these letters.
 */
export const DIMENSION_HIGH_LETTER: Readonly<Record<string, string>> = {
    rest: 'R',
    feelings: 'P',
    pressure: 'T',
    energy: 'E',
};

/** Whether a higher T-score moves toward the dimension's high letter. */
export type ScoreOrientation = 'high' | 'low';

/**
 * Returns the orientation of a T-score dimension, or null when the dimension
 * has no recorded high letter. Throws when the letters omit the high letter.
 */
export function tScoreOrientation(
    id: string,
    letters: readonly [string, string],
): ScoreOrientation | null {
    const high = DIMENSION_HIGH_LETTER[id];
    if (!high) return null;
    if (!letters.includes(high))
        throw new Error(
            `Dimension "${id}" letters must include its high letter "${high}".`,
        );
    return letters[1] === high ? 'high' : 'low';
}

/** Maps a T-score so that higher values always point to the high letter. */
export function orientedTScore(
    tScore: number,
    orientation: ScoreOrientation,
): number {
    return orientation === 'high' ? tScore : 100 - tScore;
}
