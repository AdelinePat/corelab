import RamError, { type RamErrorOptions } from "../errors/ram-error";
import { ErrorCode } from "../errors/error-code";

export class ExamAttemptNotFoundError extends RamError {
    constructor(attemptId: number, options?: RamErrorOptions) {
        super(
            ErrorCode.NotFound,
            `Exam attempt with id '${attemptId}' was not found`,
            options,
        );
    }
}
