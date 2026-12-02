import { EMAIL_PATTERN } from "../users/user-validation";
import { PASSWORD_MAX_LENGTH, EMAIL_MAX_LENGTH } from "./auth-constants";
import {
    LoginBodySchema,
    LoginResponseBodySchema,
    ChangePasswordBodySchema,
    SetPasswordBodySchema,
    ForgotPasswordBodySchema,
} from "./auth-types";
import { z } from "zod";
import { ErrorResponseSchema } from "../api-documentation/error-response-schema";
import { routeSchema } from "../api-documentation/route-schemas";
const authTag = "Auth";
// export const authResponseSchema = LoginResponseBodySchema;

export const authResponseSchema = LoginResponseBodySchema;

export const loginSchema = routeSchema(
{
    tags: [authTag],
    summary: "Log in with email and password",
    description:
        "Returns the access token in the body. The refresh token is set as an httpOnly cookie.",
    body: LoginBodySchema,
    response: {
        200: authResponseSchema,
        400: ErrorResponseSchema,
        401: ErrorResponseSchema,
    },
});

export const logoutSchema = {
    tags: [authTag],
    summary: "Log out",
    description:
        "Reads the refresh token from the cookie, revokes it and clears the cookie. Always succeeds, even without a cookie.",
    response: {
        204: z.null(),
    },
};

export const refreshSchema = {
    tags: [authTag],
    summary: "Get a new access token",
    description:
        "Reads the refresh token from the cookie, returns a new access token and rotates the cookie.",
    response: {
        200: authResponseSchema,
        401: ErrorResponseSchema,
    },
};

export const changePasswordSchema = {
    tags: [authTag],
    summary: "Change my password",
    description:
        "Returns a fresh access token (the old refresh token is replaced by a new cookie). 422 if the current password is wrong, the new one is too weak, or it is the same as the old one.",
    security: [{ bearerAuth: [] }],
    body: ChangePasswordBodySchema,
    response: {
        200: authResponseSchema,
        400: ErrorResponseSchema,
        401: ErrorResponseSchema,
        422: ErrorResponseSchema,
    },
};

export const setPasswordSchema = routeSchema({
    tags: [authTag],
    summary: "Choose a password with the link of an email",
    description:
        "For the invitation sent after an import, and for the reset links. The token comes from the link " +
        "(#token=...). It works once. Then the user is logged in: same answer and cookie as login. " +
        "422 if the link is invalid, used or expired (always the same message), or if the password is too weak.",
    authenticated: false,
    body: SetPasswordBodySchema,
    response: {
        200: authResponseSchema,
        400: ErrorResponseSchema,
        422: ErrorResponseSchema,
    },
});

export const forgotPasswordSchema = routeSchema({
    tags: [authTag],
    summary: "Ask for a password reset link",
    description:
        "Emails a link valid 1 hour if an active account has this email. The answer is always 204, " +
        "so it never tells whether the email exists.",
    authenticated: false,
    body: ForgotPasswordBodySchema,
    response: {
        204: z.null(),
        400: ErrorResponseSchema,
    },
});
