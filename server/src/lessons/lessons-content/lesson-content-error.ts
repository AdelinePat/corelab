import RamError, { type RamErrorOptions } from "../../errors/ram-error";
import { ErrorCode } from "../../errors/error-code";

export class LessonContentUnhandledTagTypeError extends RamError {
    constructor(value: unknown, options?: RamErrorOptions) {
        super(
            ErrorCode.ValidationFailed,
            `Unhandled inline type: ${String(value)}`,
            options,
        );
    }
}

export class EmptyLessonContentError extends RamError {
    constructor(options?: RamErrorOptions) {
        super(ErrorCode.ValidationFailed, "Lesson is empty", options);
    }
}
export class LessonContentConflictError extends RamError {
    constructor(options?: RamErrorOptions) {
        super(
            ErrorCode.Conflict,
            "Lesson content was modified by someone else, reload it and retry",
            options,
        );
    }
}
export class UnsupportedLessonSchemaVersionError extends RamError {
    constructor(received: number, supported: number, options?: RamErrorOptions) {
        super(
            ErrorCode.ValidationFailed, // 422: we cannot process this content
            `Unsupported lesson content schema version ${received}, expected ${supported}`,
            options,
        );
    }
}