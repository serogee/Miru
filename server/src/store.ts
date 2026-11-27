import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
    ProfileSchema,
    PreferencesSchema,
    ReflectionSchema,
    AnswerSchema,
    AnswerRowSchema,
} from '../../shared/contracts.ts';

const OwnerSchema = z
    .object({
        id: z.string(),
        profileId: z.string(),
        profileRevision: z.number().int(),
        preferences: PreferencesSchema,
        setupStatus: z
            .enum(['not-started', 'completed', 'skipped'])
            .default('not-started'),
        hasSignedIn: z.boolean().default(false),
        seededSamplesVersion: z.string().nullable().default(null),
    })
    .strict();
const BrowserSessionSchema = z
    .object({
        ownerId: z.string(),
        signedIn: z.boolean(),
        firstLoginSetupPending: z.boolean().default(false),
        lastAccountId: z.string().nullable(),
        expiresAt: z.number(),
    })
    .strict();
const StoredReflectionSchema = z
    .object({
        ownerId: z.string(),
        profileId: z.string(),
        summary: ReflectionSchema,
        selections: z.array(AnswerSchema),
        answers: z.array(AnswerRowSchema),
        note: z.string(),
    })
    .strict();
const CheckinSchema = z
    .object({
        id: z.string(),
        ownerId: z.string(),
        liveUserId: z.string().nullable().default(null),
        profileId: z.string(),
        profileRevision: z.number().int(),
        releaseId: z.string(),
        weekStart: z.string(),
        weekEnd: z.string(),
        revision: z.number().int(),
        answers: z.array(AnswerSchema),
        note: z.string(),
        retakeId: z.string().nullable(),
        replacesId: z.string().nullable().default(null),
        retakeRevision: z.number().nullable(),
        expiresAt: z.number(),
        submissions: z.record(
            z.string(),
            z
                .object({
                    fingerprint: z.string(),
                    preview: StoredReflectionSchema,
                })
                .strict(),
        ),
    })
    .strict();
export const StateSchema = z
    .object({
        schemaVersion: z.literal(1),
        owners: z.record(z.string(), OwnerSchema),
        profiles: z.record(z.string(), ProfileSchema),
        browserSessions: z.record(z.string(), BrowserSessionSchema),
        checkins: z.record(z.string(), CheckinSchema),
        reflections: z.record(z.string(), StoredReflectionSchema),
        examples: z.record(z.string(), StoredReflectionSchema),
        revisions: z.record(z.string(), z.array(StoredReflectionSchema)),
        saveKeys: z.record(
            z.string(),
            z
                .object({ fingerprint: z.string(), reflectionId: z.string() })
                .strict(),
        ),
    })
    .strict();
export type State = z.infer<typeof StateSchema>;
export type StoredReflection = z.infer<typeof StoredReflectionSchema>;
export type CheckinRecord = z.infer<typeof CheckinSchema>;
export const newState = (): State => ({
    schemaVersion: 1,
    owners: {},
    profiles: {},
    browserSessions: {},
    checkins: {},
    reflections: {},
    examples: {},
    revisions: {},
    saveKeys: {},
});
export interface DemoRepository {
    snapshot(): State;
    update<T>(operation: (state: State) => T | Promise<T>): Promise<T>;
}
export class DemoStore implements DemoRepository {
    private chain: Promise<unknown> = Promise.resolve();
    private constructor(
        private readonly file: string,
        private state: State,
    ) {}
    static async open(file: string): Promise<DemoStore> {
        try {
            const raw = JSON.parse(await readFile(file, 'utf8'));
            const state = StateSchema.parse(raw);
            for (const owner of Object.values(state.owners)) {
                if (!state.profiles[owner.profileId])
                    throw new Error('Missing profile revision.');
                if (
                    raw.owners[owner.id]?.setupStatus === undefined &&
                    owner.profileRevision > 0
                )
                    owner.setupStatus = 'completed';
                if (
                    raw.owners[owner.id]?.hasSignedIn === undefined &&
                    Object.values(state.browserSessions).some(
                        (s) =>
                            s.lastAccountId === owner.id ||
                            (s.signedIn && s.ownerId === owner.id),
                    )
                )
                    owner.hasSignedIn = true;
            }
            return new DemoStore(file, state);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT')
                return new DemoStore(file, newState());
            throw new Error(
                'Demo storage could not be read. Preserve the existing data file and restore a valid backup.',
            );
        }
    }
    snapshot(): State {
        return structuredClone(this.state);
    }
    async update<T>(operation: (state: State) => T | Promise<T>): Promise<T> {
        const task = this.chain
            .catch(() => undefined)
            .then(async () => {
                const next = structuredClone(this.state);
                const result = await operation(next);
                StateSchema.parse(next);
                await mkdir(dirname(this.file), { recursive: true });
                const temporary = `${this.file}.${randomUUID()}.tmp`;
                await writeFile(temporary, JSON.stringify(next) + '\n');
                await rename(temporary, this.file);
                this.state = next;
                return result;
            });
        this.chain = task;
        return task;
    }
}
