import type { ApiError } from '../../shared/contracts.ts';

export class ServiceError extends Error {
    constructor(
        public readonly code: ApiError['code'],
        message: string,
        public readonly fieldErrors?: Record<string, string>,
        public readonly existingEntry?: ApiError['existingEntry'],
        public readonly requiresAgeInput?: boolean,
        public readonly options?: {
            editLocked?: boolean;
            midnightRollover?: ApiError['midnightRollover'];
        },
    ) {
        super(message);
    }
}
