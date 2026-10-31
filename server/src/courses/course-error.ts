import RamError, { type RamErrorOptions } from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';

export class CourseNotFoundError extends RamError {
    constructor(courseId: number, options?: RamErrorOptions) {
        super(
            ErrorCode.NotFound,
            `Course with id '${courseId}' was not found`,
            options,
        );
    }
}
