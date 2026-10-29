import type { User } from '../users/user-types';
import type { Role } from '../users/user-types';

export type LoginBody = { email: string; password: string };
export type TokenPayload = { sub: string; role: Role, mustChangePassword: boolean; };

export type SignToken = (payload: TokenPayload) => string;

export type ChangePasswordBody = { currentPassword: string; newPassword: string };

export type AuthenticatedUser = User & { mustChangePassword: boolean };

// what login() returns to the route
export type LoginResult = {
    accessToken: string;
    refreshToken: string; // raw value: goes in the cookie, never in the body
    user: AuthenticatedUser;
};

// what the HTTP body contains
export type LoginResponseBody = Omit<LoginResult, 'refreshToken'>;

export type NewRefreshToken = {
    userId: number;
    tokenHash: string; // SHA-256 hex, 64 chars
    expiresAt: Date;
};

export type RefreshToken = NewRefreshToken & {
    createdAt: Date;
};
