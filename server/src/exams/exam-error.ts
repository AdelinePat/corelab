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

// RAM-80: the imported file is exactly the current version, nothing to save
export class DuplicateExamError extends RamError {
    constructor(
        lessonId: number,
        latest: { examId: number; version: number },
        options?: RamErrorOptions,
    ) {
        super(
            ErrorCode.Conflict,
            `The exam is identical to version ${latest.version} of lesson '${lessonId}'`,
            { ...options, details: { lessonId, ...latest } },
        );
    }
}
