import RamError, { type RamErrorOptions } from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';

export class ExamLessonNotFoundError extends RamError {
    constructor(lessonId: number, options?: RamErrorOptions) {
        super(
            ErrorCode.NotFound,
            `Lesson with id '${lessonId}' was not found`,
            options,
        );
    }
}

export class ExamNotFoundError extends RamError {
    constructor(examId: number, options?: RamErrorOptions) {
        super(
            ErrorCode.NotFound,
            `Exam with id '${examId}' was not found`,
            options,
        );
    }
}
