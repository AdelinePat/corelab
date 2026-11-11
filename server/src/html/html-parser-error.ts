import RamError, { type RamErrorOptions } from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';

// Gives HTML parsing failures a stable code for error handling.
export class HtmlParseError extends RamError {
    constructor(message?: string, options?: RamErrorOptions) {
        super(ErrorCode.HtmlInvalid, message ?? "Failed to parse HTML content", options);
    }
}
export class HtmlEmptyLessonError extends RamError {
    constructor(options?: RamErrorOptions) {
        super(ErrorCode.HtmlInvalid, "HTML lesson is empty", options);
    }
}
export class HtmlTagDuplicatedError extends RamError {
    constructor(tagName: string, options?: RamErrorOptions) {
        super(ErrorCode.HtmlInvalid, `Tag <${tagName}> is mapped twice`, options);
    }
}
export class HtmlUnhandledTagTypeError extends RamError {
    constructor(value: String, options?: RamErrorOptions) {
        super(ErrorCode.HtmlInvalid, `Unhandled inline type: ${String(value)}`, options);
    }
}
