import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { z } from 'zod';
import { emptyProfile } from '../../shared/contracts.ts';
import { tScoreOrientation } from '../../shared/dimensions.ts';
import { calculate, answerRows, validateProfile } from './assessment.ts';
import { addDays, today, weekRange } from './dates.ts';
import type { Release, ReleaseQuestion, ReleaseTarget } from './model.ts';
import type { State } from './store.ts';

const SampleRecipesSchema = z
    .object({
        version: z.string().min(1),
        profiles: z.record(
            z.string(),
            z
                .object({
                    ageYears: z.number().int().positive(),
                    referenceSex: z.enum(['female', 'male']),
                    heightCm: z.number().positive(),
                    weightKg: z.number().positive(),
                })
                .strict(),
        ),
        weeks: z
            .array(
                z
                    .object({
                        id: z.string().min(1),
                        profile: z.string(),
                        targets: z.record(
                            z.string(),
                            z.number().min(0).max(100).nullable(),
                        ),
                        note: z.string(),
                    })
                    .strict(),
            )
            .length(12),
    })
    .strict();
export type SampleRecipes = z.infer<typeof SampleRecipesSchema>;

export async function loadSampleRecipes(root: string) {
    return SampleRecipesSchema.parse(
        JSON.parse(
            await readFile(join(root, 'config/demo-samples.json'), 'utf8'),
        ),
    );
}

function isReleaseTarget(
    value: Release | ReleaseTarget,
): value is ReleaseTarget {
    return (
        'kind' in value && (value.kind === 'single' || value.kind === 'pair')
    );
}

function selectSampleChoice(
    config: Release,
    question: ReleaseQuestion,
    target: number | null,
    recipeId: string,
) {
    const hasPercentageChoices = question.choices.some(
        (c) => c.kind !== 'not-sure' && typeof c.percentage === 'number',
    );
    if (hasPercentageChoices) {
        if (target === null) {
            const notSure = question.choices.find((c) => c.kind === 'not-sure');
            if (notSure) return notSure;
        }
        const exact = question.choices.find(
            (c) => (c.percentage ?? null) === target,
        );
        if (exact) return exact;
        const desired = target ?? 50;
        const scored = question.choices.filter(
            (c) => c.kind !== 'not-sure' && typeof c.percentage === 'number',
        );
        if (scored.length > 0) {
            return scored.reduce((best, candidate) =>
                Math.abs(candidate.percentage! - desired) <
                Math.abs(best.percentage! - desired)
                    ? candidate
                    : best,
            );
        }
    }

    const scored = question.choices.filter(
        (c) => c.kind !== 'not-sure' && typeof c.score === 'number',
    );
    if (scored.length > 0) {
        const dimension = config.rules.dimensions.find((d) =>
            d.questionIds.includes(question.id),
        );
        const desired = target ?? 50;
        const invert =
            dimension?.method === 'promis-sum-t@1' &&
            tScoreOrientation(dimension.id, dimension.letters) === 'low';
        const ratio = (invert ? 100 - desired : desired) / 100;
        const index = Math.min(
            scored.length - 1,
            Math.max(0, Math.round(ratio * (scored.length - 1))),
        );
        return scored[index]!;
    }

    throw new Error(
        `Sample ${recipeId} has no matching choice for ${question.id}`,
    );
}

export function seedSampleWeeks(
    state: State,
    ownerId: string,
    configOrTarget: Release | ReleaseTarget,
    recipes: SampleRecipes,
    date: Date,
) {
    const owner = state.owners[ownerId];
    if (owner.seededSamplesVersion) return;
    const target: ReleaseTarget = isReleaseTarget(configOrTarget)
        ? configOrTarget
        : { kind: 'single', release: configOrTarget };
    const reserved = new Set([
        ...Object.values(state.reflections)
            .filter((r) => r.ownerId === ownerId)
            .map((r) => r.summary.weekStart),
        ...Object.values(state.checkins)
            .filter(
                (c) => c.ownerId === ownerId && c.expiresAt > date.getTime(),
            )
            .map((c) => c.weekStart),
    ]);
    const current = weekRange(today(date), owner.preferences.weekStartsOn);
    let offset = 0;
    for (const recipe of recipes.weeks) {
        let range;
        do {
            range = weekRange(
                addDays(current.weekStart, --offset * 7),
                owner.preferences.weekStartsOn,
            );
        } while (reserved.has(range.weekStart));
        reserved.add(range.weekStart);
        const template = recipes.profiles[recipe.profile];
        if (!template)
            throw new Error(`Unknown sample profile: ${recipe.profile}`);
        const config =
            target.kind === 'single'
                ? target.release
                : template.ageYears <= 17
                  ? target.pediatric
                  : target.adult;
        const year = Number(range.weekEnd.slice(0, 4)) - template.ageYears;
        const profile = validateProfile(
            {
                ...emptyProfile,
                dateOfBirth: `${year}-01-15`,
                referenceSex: template.referenceSex,
                height: { unit: 'cm', value: template.heightCm },
                weight: { unit: 'kg', value: template.weightKg },
                measuredOn: range.weekEnd,
                provenance: 'estimated',
            },
            date,
        );
        const selections = config.questions.questions.map((question) => {
            if (!(question.categoryId in recipe.targets))
                throw new Error(
                    `Missing sample category: ${question.categoryId}`,
                );
            const desired = recipe.targets[question.categoryId];
            const choice = selectSampleChoice(
                config,
                question,
                desired,
                recipe.id,
            );
            return { questionId: question.id, choiceId: choice.id };
        });
        const id = `sample-${randomUUID()}`,
            profileId = randomUUID();
        state.profiles[profileId] = profile;
        state.reflections[id] = {
            ownerId,
            profileId,
            summary: {
                id,
                ...range,
                createdAt: date.toISOString(),
                updatedAt: date.toISOString(),
                revision: 1,
                sample: true,
                sampleEdited: false,
                result: calculate(config, selections, profile),
            },
            selections,
            answers: answerRows(config, selections),
            note: recipe.note,
        };
    }
    const versionKey =
        target.kind === 'single'
            ? target.release.manifest.releaseId
            : target.id;
    owner.seededSamplesVersion = `${versionKey}/${recipes.version}`;
}
