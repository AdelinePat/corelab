import RamError, { type RamErrorOptions } from "../errors/ram-error";
import { ErrorCode } from "../errors/error-code";
import type { NewLesson } from "./lesson-types";
export class LessonContentAlreadyExistsError extends RamError {
    constructor(
        message = "Lesson content already exists",
        options?: RamErrorOptions,
    ) {
        super(ErrorCode.Conflict, message, options);
    }
}

export class FailToCreateLessonDocument extends RamError {
    constructor(options?: RamErrorOptions) {
        super(ErrorCode.Timeout, "Lesson content couldn't be created", options);
    }
}

export class FailToUpdateLessonDocument extends RamError {
    constructor(options?: RamErrorOptions) {
        super(ErrorCode.Timeout, "Lesson content couldn't be updated", options);
    }
}


export class InvalidLessonContentError extends RamError {
    constructor(options?: RamErrorOptions) {
        super(ErrorCode.ValidationFailed, "Lesson content is invalid", options);
    }
}

export class LessonNotFoundError extends RamError {
    constructor(lessonId: number, options?: RamErrorOptions) {
        super(ErrorCode.NotFound, `Lesson with id '${lessonId}' not found`, options);
    }
}

export class AlreadyExistsLessonError extends RamError {
    constructor(lesson: NewLesson, options?: RamErrorOptions) {
        super(ErrorCode.Conflict, `Lesson titled '${lesson.title}' in course id '${lesson.courseId}' already exist`, options);
    }
}