import { ErrorCode } from '../errors/error-code';
import RamError, { type RamErrorOptions } from '../errors/ram-error';

function defineError(code: ErrorCode, defaultMessage: string) {
    return class extends RamError {
        constructor(message = defaultMessage, options?: RamErrorOptions) {
            super(code, message, options);
        }
    };
}

export class WrongCredentialsError extends defineError(
    ErrorCode.Unauthorized,
    'Invalid email or password',
) {}

export class InvalidRefreshError extends defineError(
    ErrorCode.Unauthorized,
    'Invalid refresh token',
) {}

export class UnauthorizedError extends defineError(
    ErrorCode.Unauthorized,
    'Unauthorized',
) {}

export class WrongCurrentPasswordError extends defineError(
    ErrorCode.ValidationFailed,
    'Current password is incorrect',
) {}

// the broken rules are in details, so the user knows what to fix
export class WeakPasswordError extends defineError(
    ErrorCode.ValidationFailed,
    'Password is too weak',
) {}

export class SamePasswordError extends defineError(
    ErrorCode.ValidationFailed,
    'New password must differ from the current one',
) {}

export class PasswordChangeRequiredError extends defineError(
    ErrorCode.PasswordChangeRequired,
    'You must change your password before continuing',
) {}


// missing, already used or expired: always the same answer, so the link reveals nothing
export class InvalidPasswordTokenError extends defineError(
    ErrorCode.ValidationFailed,
    'This link is invalid or has expired. Ask for a new one.',
) {}

export class MailNotSentError extends defineError(
    ErrorCode.MailNotSent,
    'The email could not be sent. Try again later.',
) {}
