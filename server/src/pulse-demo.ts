import { addDays } from '../../shared/dates.ts';
import type { PulseSourceRow } from './store/types.ts';

function mulberry32(seed: number) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

function round1(value: number): number {
    return Math.round(value * 10) / 10;
}

/**
 * Generates a deterministic, realistic 90-day synthetic clearing cohort
 * anchored to `todayDate` (never persisted to the database).
 * Includes both adult (18+) and pediatric (13-17) releases, weekday rhythms,
 * context pairings, and returning 7-14 day pairs per synthetic user.
 */
export function generateDemoPulseRows(todayDate: string): PulseSourceRow[] {
    const rng = mulberry32(20261211);
    const rows: PulseSourceRow[] = [];
    const totalUsers = 144;

    for (let u = 0; u < totalUsers; u++) {
        const userId = `pulse-demo-user-${String(u + 1).padStart(3, '0')}`;
        const isPediatric = u % 3 === 0; // 48 pediatric, 96 adult
        const releaseVersion = isPediatric
            ? 'miru-weekly-v1-pediatric'
            : 'miru-weekly-v1-adult';

        // Per-user baseline offset spanning both sides of the PROMIS T 45/55 cutoffs.
        const baseRest = (rng() - 0.5) * 18;
        const baseFeel = (rng() - 0.5) * 18;
        const baseCalm = (rng() - 0.5) * 18;
        const baseEnergy = (rng() - 0.5) * 18;

        // Every user logs a natural cadence of ~1 entry every 4-8 days over 90 days,
        // plus most users have a recent entry in the past 6 days AND a prior entry 7-10 days earlier.
        const entryOffsets = new Set<number>();
        const recentOffset =
            u < 110 ? Math.floor(rng() * 5) : Math.floor(rng() * 14);
        entryOffsets.add(recentOffset);
        entryOffsets.add(recentOffset + 7 + Math.floor(rng() * 3));

        let day = recentOffset + 14 + Math.floor(rng() * 5);
        while (day < 90) {
            entryOffsets.add(day);
            day += 5 + Math.floor(rng() * 6);
        }

        const sortedOffsets = [...entryOffsets].sort((a, b) => b - a);
        let prevStrain = 0;

        for (const daysAgo of sortedOffsets) {
            const entryDate = addDays(todayDate, -daysAgo);
            const dow = new Date(`${entryDate}T00:00:00Z`).getUTCDay();
            // Gentle calendar wave + weekday rhythm (Tue/Wed heavier, Sat/Sun lighter).
            const wave = Math.sin((daysAgo / 14) * Math.PI) * 3.0;
            const dowLift =
                dow === 6
                    ? 2.2
                    : dow === 0
                      ? 1.6
                      : dow === 2
                        ? -2.2
                        : dow === 3
                          ? -1.6
                          : 0;
            // Mild mean reversion so heavy weeks naturally tend to recover a week later.
            const reversion = -prevStrain * 0.35;

            const restWell = clamp(
                45.8 +
                    baseRest * 0.7 +
                    wave +
                    dowLift +
                    reversion +
                    (rng() - 0.5) * 16,
                32,
                72,
            );
            const feelWell = clamp(
                47.2 +
                    baseFeel * 0.7 +
                    wave * 0.8 +
                    dowLift * 0.7 +
                    reversion +
                    (rng() - 0.5) * 16,
                32,
                72,
            );
            const calmWell = clamp(
                45.6 +
                    baseCalm * 0.7 +
                    wave * 1.0 +
                    dowLift * 0.8 +
                    reversion +
                    (rng() - 0.5) * 16,
                32,
                72,
            );
            const energyWell = clamp(
                45.4 +
                    baseEnergy * 0.7 +
                    wave * 0.9 +
                    dowLift * 0.7 +
                    reversion +
                    (rng() - 0.5) * 16,
                32,
                72,
            );

            prevStrain = 46 - (restWell + calmWell) / 2;

            // Convert wellness-up T-scores back to authentic PROMIS rawT + orientation.
            const restRawT = round1(100 - restWell); // higher = more sleep impairment (S >= 55)
            const feelRawT = isPediatric
                ? round1(feelWell) // Pediatric Positive Affect: higher = more positive (P >= 45)
                : round1(100 - feelWell); // Adult Depression: higher = more low mood (L >= 55)
            const pressureRawT = round1(100 - calmWell); // higher = more tense (T >= 55)
            const energyRawT = round1(100 - energyWell); // higher = more fatigue (D >= 55)

            const restLetter = Math.round(restRawT) >= 55 ? 'S' : 'R';
            const feelLetter = isPediatric
                ? Math.round(feelRawT) >= 45
                    ? 'P'
                    : 'L'
                : Math.round(feelRawT) >= 55
                  ? 'L'
                  : 'P';
            const pressureLetter = Math.round(pressureRawT) >= 55 ? 'T' : 'C';
            const energyLetter = Math.round(energyRawT) >= 55 ? 'D' : 'E';

            // Correlated everyday context letters (M/H, F/I, A/B).
            const moveLetter =
                rng() < (calmWell > 50 ? 0.68 : 0.36) ? 'M' : 'H';
            const foodLetter =
                rng() < (energyWell > 50 ? 0.72 : 0.34) ? 'F' : 'I';
            const accessLetter =
                rng() < (feelWell > 50 ? 0.74 : 0.42) ? 'A' : 'B';

            rows.push({
                userId,
                entryDate,
                releaseVersion,
                code: `${restLetter}${feelLetter}${pressureLetter}${energyLetter}`,
                contextCode: `${moveLetter}${foodLetter}${accessLetter}`,
                dimensions: [
                    {
                        id: 'rest',
                        letter: restLetter,
                        tScore: restRawT,
                        orientation: 'low',
                    },
                    {
                        id: 'feelings',
                        letter: feelLetter,
                        tScore: feelRawT,
                        orientation: isPediatric ? 'high' : 'low',
                    },
                    {
                        id: 'pressure',
                        letter: pressureLetter,
                        tScore: pressureRawT,
                        orientation: 'high',
                    },
                    {
                        id: 'energy',
                        letter: energyLetter,
                        tScore: energyRawT,
                        orientation: 'low',
                    },
                ],
            });
        }
    }

    return rows;
}
