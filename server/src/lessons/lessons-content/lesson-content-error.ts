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
