import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
    newState,
    StateSchema,
    type DemoRepository,
    type State,
} from './types.ts';

export class DemoStore implements DemoRepository {
    private chain: Promise<unknown> = Promise.resolve();
    private constructor(
        private readonly file: string,
        private state: State,
    ) {}
    static async open(file: string): Promise<DemoStore> {
        try {
            const raw = JSON.parse(await readFile(file, 'utf8'));
            // Reset legacy weekly schemaVersion 1 demo state cleanly instead of backfilling.
            if (
                raw &&
                typeof raw === 'object' &&
                !Array.isArray(raw) &&
                (raw as { schemaVersion?: unknown }).schemaVersion === 1
            ) {
                return new DemoStore(file, newState());
            }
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
