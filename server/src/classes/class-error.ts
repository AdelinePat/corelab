import RamError, { type RamErrorOptions } from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';

export class ClassNotFoundError extends RamError {
    constructor(message = 'Class not found', options?: RamErrorOptions) {
        super(ErrorCode.NotFound, message, options);
    }
}

export class ClassAlreadyExistsError extends RamError {
    constructor(className: string, options?: RamErrorOptions) {
        super(ErrorCode.Conflict, `Class ${className} already exists`, options);
    }
}

export class InvalidClassNameError extends RamError {
    constructor(options?: RamErrorOptions) {
        super(ErrorCode.ValidationFailed, `invalid class name`, options);
    }
}
