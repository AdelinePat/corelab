import type { TokenPayload } from "../auth/auth-types";
import { Role } from "../users/user-types";
import { AuthMessageSchema } from "./notification-schemas";
// A browser cannot put an Authorization header on a WebSocket, and a token
// in the URL ends up in the logs. So the client opens the socket, then sends
// its access token as the very first message:
//     { "type": "auth", "token": "<access token>" }

// 4000-4999 are free for the application. Same code for every refusal,
// so the client learns nothing about why.
export const CLOSE_UNAUTHORIZED = 4401;

export type VerifiedToken = TokenPayload & { exp: number }; // exp in seconds

export type NotificationUser = {
    userId: number;
    expiresAt: number; // milliseconds, when the access token stops being valid
};

// the token of the first message, or null when the message is not a valid auth message
export function readAuthToken(raw: string): string | null {
    let json: unknown;
    try {
        json = JSON.parse(raw);
    } catch {
        return null;
    }
    const parsed = AuthMessageSchema.safeParse(json);
    return parsed.success ? parsed.data.token : null;
}

// same rules as the student HTTP routes: a student who already chose a password
export function toNotificationUser(token: VerifiedToken): NotificationUser | null {
    if (token.role !== Role.Student) return null;
    if (token.mustChangePassword) return null;
    // a token that never expires would keep the socket open forever: refused
    if (typeof token.exp !== "number" || !Number.isFinite(token.exp)) return null;

    const userId = Number(token.sub);
    if (!Number.isInteger(userId) || userId < 1) return null;

    return { userId, expiresAt: token.exp * 1000 };
}
