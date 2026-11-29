import { EMAIL_PATTERN } from "../users/user-validation";
import { PASSWORD_MAX_LENGTH, EMAIL_MAX_LENGTH } from "./auth-constants";
import {
    LoginBodySchema,
    LoginResponseBodySchema,
    ChangePasswordBodySchema,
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
