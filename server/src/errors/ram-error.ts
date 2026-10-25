import type { ErrorCode } from "./error-code";

export default class RamError extends Error {
    readonly code: ErrorCode;          // ← not "string"

    constructor(code: ErrorCode, message: string, options?: ErrorOptions) {
        super(message, options);
        this.name = "RamError";
        this.code = code;
    }
}