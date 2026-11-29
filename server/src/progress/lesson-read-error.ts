import RamError, { type RamErrorOptions } from "../errors/ram-error";
import { ErrorCode } from "../errors/error-code";

// a lesson with an exam is done by passing its exam, not by "mark as read"
export class LessonHasExamError extends RamError {
    constructor(lessonId: number, options?: RamErrorOptions) {
        super(
            ErrorCode.ValidationFailed, // 422: the request is valid, but not for this lesson
            `Lesson with id '${lessonId}' has an exam: pass the exam instead of marking it as read`,
            options,
        );
    }
}
