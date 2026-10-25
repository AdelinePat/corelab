import RamError from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code'

export class CsvParseError extends RamError {
    constructor(message: string, options?: { cause?: unknown }) {
        super(ErrorCode.CsvInvalid, message, options);
    }
}
