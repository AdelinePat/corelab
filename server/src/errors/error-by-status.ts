import { ErrorCode } from './error-code';

export const HTTP_STATUS_BY_CODE: Record<ErrorCode, number> = {
    [ErrorCode.CsvInvalid]: 400,
    [ErrorCode.HtmlInvalid]: 400,
    [ErrorCode.Unauthorized]: 401,
    [ErrorCode.Forbidden]: 403,
    [ErrorCode.PasswordChangeRequired]: 403,
    [ErrorCode.NotFound]: 404,
    [ErrorCode.Conflict]: 409,
    [ErrorCode.UnsupportedMediaType]: 415,
    [ErrorCode.ValidationFailed]: 422,
    [ErrorCode.TooManyRequests]: 429,
    [ErrorCode.MailNotSent]: 502, // the mail server refused or was unreachable
    [ErrorCode.Timeout]: 504,
};
