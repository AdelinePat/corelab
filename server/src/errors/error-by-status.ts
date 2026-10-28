import { ErrorCode } from './error-code';

export const HTTP_STATUS_BY_CODE: Record<ErrorCode, number> = {
    [ErrorCode.CsvInvalid]: 400,
    [ErrorCode.HtmlInvalid]: 400,
    [ErrorCode.ValidationFailed]: 422,
    [ErrorCode.NotFound]: 404,
    [ErrorCode.Forbidden]: 403,
    [ErrorCode.Unauthorized]: 401,
    [ErrorCode.Timeout]: 504,
    [ErrorCode.UnsupportedMediaType]: 415,
    [ErrorCode.TooManyRequests]: 429,
    [ErrorCode.Conflict]: 409,
};
