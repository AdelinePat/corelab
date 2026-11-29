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

export type AnswerProblem = {
    questionId: number;
    choiceId?: number;
    reason: string;
};

export class InvalidAnswersError extends RamError {
    constructor(problems: AnswerProblem[], options?: RamErrorOptions) {
        super(ErrorCode.ValidationFailed, 'The answers do not match the exam', {
            ...options,
            details: problems,
        });
    }
}

export class InvalidPassThresholdError extends RamError {
    constructor(passThreshold: number, maxScore: number, options?: RamErrorOptions) {
        super(ErrorCode.ValidationFailed, `Passthreshold '${passThreshold}' cannot be greater than max score ; ${maxScore} of the exam`, 
            options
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

// the lesson has no exam, or the student cannot reach it: same answer for both
export class LessonExamNotFoundError extends RamError {
    constructor(lessonId: number, options?: RamErrorOptions) {
        super(
            ErrorCode.NotFound,
            `No exam was found for lesson '${lessonId}'`,
            options,
        );
    }
}
