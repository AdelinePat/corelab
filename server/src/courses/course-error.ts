import RamError, { type RamErrorOptions } from "../errors/ram-error";
import { ErrorCode } from "../errors/error-code";

export enum CourseProblemCode {
    NotFound = "NOT_FOUND",
    Archived = "ARCHIVED",
}

export type CourseProblem = {
    courseId: number;
    reason: CourseProblemCode;
};
export class CourseNotFoundError extends RamError {
    constructor(courseId: number, options?: RamErrorOptions) {
        super(
            ErrorCode.NotFound,
            `Course with id '${courseId}' was not found`,
            options,
        );
    }
}
export class CoursesNotFoundError extends RamError {
    constructor(courseIds: number[], options?: RamErrorOptions) {
        super(
            ErrorCode.NotFound,
            `Courses with ids '${courseIds.join(", ")}' were not found`,
            options,
        );
    }
}

export class AlreadyExistsCourseError extends RamError {
    constructor(courseTitle: string, options?: RamErrorOptions) {
        super(ErrorCode.Conflict, `Course titled '${courseTitle}' already exist`, options);
    }
}
export class InvalidCourseError extends RamError {
    constructor(problems: CourseProblem[], options?: RamErrorOptions) {
        super(ErrorCode.ValidationFailed, "Invalid courses", {
            ...options,
            details: { problems },
        });
    }
}

export class CourseNotAssignedError extends RamError {
    constructor(courseId: number, classId: number, options?: RamErrorOptions) {
        super(
            ErrorCode.NotFound,
            `Course with id '${courseId}' is not assigned to class with id '${classId}'`,
            options,
        );
    }
}
