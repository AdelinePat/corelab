import RamError, { type RamErrorOptions } from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';

export class ClassNotFoundError extends RamError {
    constructor(classId: number, options?: RamErrorOptions) {
        super(ErrorCode.NotFound, `Class id '' not found`, options);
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
