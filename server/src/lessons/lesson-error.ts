import RamError, { type RamErrorOptions } from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';

export class LessonContentAlreadyExistsError extends RamError {
    constructor(
        message = 'Lesson content already exists',
        options?: RamErrorOptions,
    ) {
        super(ErrorCode.Conflict, message, options);
    }
}

export class FailToCreateLessonDocument extends RamError {
    constructor(
        options?: RamErrorOptions
    ) {
        super(ErrorCode.Timeout, "Lesson content couldn't be created", options)
    }
}