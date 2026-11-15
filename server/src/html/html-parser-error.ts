import RamError, { type RamErrorOptions } from "../errors/ram-error";
import { ErrorCode } from "../errors/error-code";

// Gives HTML parsing failures a stable code for error handling.
export class HtmlParseError extends RamError {
    constructor(message?: string, options?: RamErrorOptions) {
        super(
            ErrorCode.HtmlInvalid,
            message ?? "Failed to parse HTML content",
            options,
        );
    }
}
export class HtmlTagDuplicatedError extends RamError {
    constructor(tagName: string, options?: RamErrorOptions) {
        super(
            ErrorCode.HtmlInvalid,
            `Tag <${tagName}> is mapped twice`,
            options,
        );
    }
}
