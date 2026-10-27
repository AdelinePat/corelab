import type { ErrorCode } from './error-code';

export type RamErrorOptions = {
    cause?: unknown;
    details?: unknown;
};

export default class RamError extends Error {
    readonly details?: unknown;

    constructor(
        public readonly code: ErrorCode,
        message: string,
        options?: { cause?: unknown; details?: unknown },
    ) {
        super(message, { cause: options?.cause });
        this.name = new.target.name;
        this.details = options?.details;
    }
}
