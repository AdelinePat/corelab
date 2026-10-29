import RamError, { type RamErrorOptions } from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';

export class CourseNotFoundError extends RamError {
    constructor(message = 'Course not found', options?: RamErrorOptions) {
        super(ErrorCode.NotFound, message, options);
    }
}