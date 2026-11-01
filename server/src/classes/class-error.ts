import RamError, { type RamErrorOptions } from '../errors/ram-error';
import { ErrorCode } from "../errors/error-code";

export enum ClassMemberProblemCode {
    NotFound = 'NOT_FOUND',
    Archived = 'ARCHIVED',
    NotAStudent = 'NOT_A_STUDENT',
}

export type ClassMemberProblem = {
    userId: number
    reason: ClassMemberProblemCode
}

export class InvalidClassMembersError extends RamError {
    constructor(problems: ClassMemberProblem[], options?: RamErrorOptions) {
        super(ErrorCode.ValidationFailed, 'Invalid class members', {
            ...options,
            details: { problems },
        });
    }
}

export class ClassNotFoundError extends RamError {
    constructor(classId: number, options?: RamErrorOptions) {
        super(ErrorCode.NotFound, `Class id '${classId}' not found`, options);
    }
}

export class ClassesNotFoundError extends RamError {
    constructor(classIds: Set<number>, options?: RamErrorOptions) {
        super(ErrorCode.NotFound, `At least one class not found in ids : '${Array.from(classIds)}'`, options);
    }
}

export class ClassAlreadyExistsError extends RamError {
    constructor(className: string, options?: RamErrorOptions) {
        super(ErrorCode.Conflict, `Class ${className} already exists`, options);
    }
}

export class InvalidClassNameError extends RamError {
    constructor(options?: RamErrorOptions) {
        super(ErrorCode.ValidationFailed, `invalid class name`, options);
    }
}
