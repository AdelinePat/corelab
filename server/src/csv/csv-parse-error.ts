import RamError, { type RamErrorOptions } from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';

export class CsvParseError extends RamError {
    constructor(message: string, options?: RamErrorOptions) {
        super(ErrorCode.CsvInvalid, message, options);
    }
}
