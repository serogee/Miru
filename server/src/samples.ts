import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { z } from 'zod';
import { emptyProfile } from '../../shared/contracts.ts';
import { calculate, answerRows, validateProfile } from './assessment.ts';
import { addDays, today, weekRange } from './dates.ts';
import type { Release } from './model.ts';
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

export function seedSampleWeeks(
    state: State,
    ownerId: string,
    config: Release,
    recipes: SampleRecipes,
    date: Date,
) {
    const owner = state.owners[ownerId];
    if (owner.seededSamplesVersion) return;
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
            const target = recipe.targets[question.categoryId];
            const choice = question.choices.find(
                (c) => c.percentage === target,
            );
            if (!choice)
                throw new Error(
                    `Sample ${recipe.id} has no matching choice for ${question.id}`,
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
    owner.seededSamplesVersion = `${config.manifest.releaseId}/${recipes.version}`;
}
