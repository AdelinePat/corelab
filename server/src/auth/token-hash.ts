import { createHash, randomBytes } from "node:crypto";

// a random token: 32 bytes, as 64 hex characters
export function generateRawToken(): string {
    return randomBytes(32).toString("hex");
}

// only this hash is stored (refresh tokens and password links): a database leak gives no usable token
export function hashToken(raw: string): string {
    return createHash("sha256").update(raw).digest("hex");
}
