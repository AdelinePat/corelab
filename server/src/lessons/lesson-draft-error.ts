import RamError, { type RamErrorOptions } from "../errors/ram-error";
import { ErrorCode } from "../errors/error-code";

// 404: the lesson has no draft (a normal case for the editor: start from the published content)
export class LessonDraftNotFoundError extends RamError {
    constructor(lessonId: number, options?: RamErrorOptions) {
        super(ErrorCode.NotFound, `Lesson with id '${lessonId}' has no draft`, options);
    }
}
