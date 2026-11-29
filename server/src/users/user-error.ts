import RamError, { type RamErrorOptions } from '../errors/ram-error';
import { ErrorCode } from '../errors/error-code';

export class UserAlreadyExistsError extends RamError {
    constructor(email: string, options?: RamErrorOptions) {
        super(
            ErrorCode.Conflict,
            `A user with the email '${email}' already exists`,
            options,
        );
    }
}

export class UsersDoesNotExistError extends RamError {
    constructor(ids: Set<number>, options?: RamErrorOptions) {
        super(
            ErrorCode.NotFound,
            `At least one of the users with ids '${Array.from(ids).join("', '")}' does not exist`,
            options,
        );
    }
}
