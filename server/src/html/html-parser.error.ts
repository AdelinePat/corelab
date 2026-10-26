import RamError from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';

// Gives HTML parsing failures a stable code for error handling.
export class HtmlParseError extends RamError {
    constructor(message: string, options?: { cause?: unknown }) {
        super(message, ErrorCode.HtmlInvalid, options);
    }
}