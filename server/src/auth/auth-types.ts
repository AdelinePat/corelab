import { z } from "zod";
import { UserSchema, Role } from "../users/user-types";
import { EMAIL_PATTERN } from "../users/user-validation";
import { EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH } from "./auth-constants";

// Login request
export const LoginBodySchema = z.strictObject({
    email: z
        .string()
        .min(1)
        .max(EMAIL_MAX_LENGTH)
        .regex(EMAIL_PATTERN),
    password: z
        .string()
        .min(1)
        .max(PASSWORD_MAX_LENGTH),
});

export type LoginBody = z.infer<typeof LoginBodySchema>;

export type TokenPayload = {
    sub: string;
    role: Role;
    mustChangePassword: boolean;
};

export type SignToken = (payload: TokenPayload) => string;

// Change password request
export const ChangePasswordBodySchema = z.strictObject({
    currentPassword: z
        .string()
        .min(1)
        .max(PASSWORD_MAX_LENGTH),
    newPassword: z
        .string()
        .min(1)
        .max(PASSWORD_MAX_LENGTH),
});

export type ChangePasswordBody = z.infer<typeof ChangePasswordBodySchema>;

// Set password with the link of the email: the token replaces the current password
export const SetPasswordBodySchema = z.strictObject({
    token: z.string().regex(/^[a-f0-9]{64}$/), // what generateRawToken() makes
    newPassword: z
        .string()
        .min(1)
        .max(PASSWORD_MAX_LENGTH),
});

export type SetPasswordBody = z.infer<typeof SetPasswordBodySchema>;

// Forgot password: only the email
export const ForgotPasswordBodySchema = z.strictObject({
    email: z
        .string()
        .min(1)
        .max(EMAIL_MAX_LENGTH)
        .regex(EMAIL_PATTERN),
});

export type ForgotPasswordBody = z.infer<typeof ForgotPasswordBodySchema>;

// Authenticated user
export const AuthenticatedUserSchema = UserSchema.extend({
    mustChangePassword: z.boolean(),
});

export type AuthenticatedUser = z.infer<typeof AuthenticatedUserSchema>;

// what login() returns to the route
// What login() returns to the route
export const LoginResultSchema = z.strictObject({
    accessToken: z.string(),
    refreshToken: z.string(),
    user: AuthenticatedUserSchema,
});

export type LoginResult = z.infer<typeof LoginResultSchema>;

// What the HTTP body contains (refreshToken is never exposed)
export const LoginResponseBodySchema = LoginResultSchema.omit({
    refreshToken: true,
});

export type LoginResponseBody =
    z.infer<typeof LoginResponseBodySchema>;

// New refresh token
export const NewRefreshTokenSchema = z.strictObject({
    userId: z.number().int(),
    tokenHash: z.string().regex(/^[a-f0-9]{64}$/i),
    expiresAt: z.date(),
});

export type NewRefreshToken = z.infer<typeof NewRefreshTokenSchema>;
// Existing refresh token
export const RefreshTokenSchema = NewRefreshTokenSchema.extend({
    createdAt: z.date(),
});

export type RefreshToken = z.infer<typeof RefreshTokenSchema>;
