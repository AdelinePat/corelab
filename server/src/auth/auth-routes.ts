import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import type {
    LoginBody,
    SignToken,
    ChangePasswordBody,
    SetPasswordBody,
    ForgotPasswordBody,
} from "./auth-types";
import { login, logout, refresh, changePassword, setPasswordWithLink } from "./auth-service";
import { requestPasswordReset } from "./password-link-service";
import type { MailContext } from "../mail/mailer";
import {
    ACCESS_TOKEN_TTL,
    REFRESH_COOKIE_NAME,
    REFRESH_COOKIE_MAX_AGE_S,
} from "./auth-constants";
import { authenticate } from "./auth-middleware";
import {
    loginSchema,
    logoutSchema,
    changePasswordSchema,
    refreshSchema,
    setPasswordSchema,
    forgotPasswordSchema,
} from "./auth-schemas";
import { toFastifyJsonSchema } from "../api-documentation/route-schemas";
import { authResponseSchema } from "./auth-schemas";

export const REFRESH_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/auth",
} as const;
// import { toFastifyJsonSchema } from "../api-documentation/route-schemas";

function createSignToken(app: FastifyInstance): SignToken {
    return (payload) => app.jwt.sign(payload, { expiresIn: ACCESS_TOKEN_TTL });
}

function loginRoute(app: FastifyInstance, pool: Pool, signToken: SignToken) {
    app.post<{ Body: LoginBody }>(
        "/api/auth/login",
        { schema: loginSchema },
        async (request, reply) => {
            const { email, password } = request.body;

            const result = await login(pool, signToken, email, password);
            const { refreshToken, ...body } = result;

            return reply
                .setCookie(REFRESH_COOKIE_NAME, refreshToken, {
                    ...REFRESH_COOKIE_OPTIONS,
                    maxAge: REFRESH_COOKIE_MAX_AGE_S,
                })
                .code(200)
                .send(body);
        },
    );
}

function logoutRoute(app: FastifyInstance, pool: Pool) {
    app.post(
        "/api/auth/logout",
        { schema: logoutSchema },
        async (request, reply) => {
            const refreshToken = request.cookies[REFRESH_COOKIE_NAME];

            await logout(pool, refreshToken);

            return reply
                .clearCookie(REFRESH_COOKIE_NAME, REFRESH_COOKIE_OPTIONS)
                .code(204)
                .send();
        },
    );
}

function refreshRoute(app: FastifyInstance, pool: Pool, signToken: SignToken) {
    app.post(
        "/api/auth/refresh",
        { schema: refreshSchema },
        async (request, reply) => {
            const oldRefreshToken = request.cookies[REFRESH_COOKIE_NAME];

            const result = await refresh(pool, signToken, oldRefreshToken);
            const { refreshToken: newRefreshToken, ...body } = result;

            return reply
                .setCookie(REFRESH_COOKIE_NAME, newRefreshToken, {
                    ...REFRESH_COOKIE_OPTIONS,
                    maxAge: REFRESH_COOKIE_MAX_AGE_S,
                })
                .code(200)
                .send(body);
        },
    );
}

function changePasswordRoute(
    app: FastifyInstance,
    pool: Pool,
    signToken: SignToken,
) {
    app.post<{ Body: ChangePasswordBody }>( // gives request.body its type
        "/api/auth/change-password",
        { onRequest: [authenticate], schema: changePasswordSchema },
        async (request, reply) => {
            const { currentPassword, newPassword } = request.body;
            const userId = Number(request.user.sub);

            const { refreshToken, ...body } = await changePassword(
                pool,
                signToken,
                userId,
                currentPassword,
                newPassword,
            );

            return reply
                .setCookie(REFRESH_COOKIE_NAME, refreshToken, {
                    ...REFRESH_COOKIE_OPTIONS,
                    maxAge: REFRESH_COOKIE_MAX_AGE_S,
                })
                .code(200)
                .send(body);
        },
    );
}

// public: the link of the email proves who the user is (no authenticate)
function setPasswordRoute(app: FastifyInstance, pool: Pool, signToken: SignToken) {
    app.post<{ Body: SetPasswordBody }>(
        "/api/auth/set-password",
        { schema: setPasswordSchema },
        async (request, reply) => {
            const { token, newPassword } = request.body;

            const { refreshToken, ...body } = await setPasswordWithLink(pool, signToken, token, newPassword);

            // logged in at once, like after login
            return reply
                .setCookie(REFRESH_COOKIE_NAME, refreshToken, {
                    ...REFRESH_COOKIE_OPTIONS,
                    maxAge: REFRESH_COOKIE_MAX_AGE_S,
                })
                .code(200)
                .send(body);
        },
    );
}

function forgotPasswordRoute(app: FastifyInstance, pool: Pool, mail: MailContext) {
    app.post<{ Body: ForgotPasswordBody }>(
        "/api/auth/forgot-password",
        { schema: forgotPasswordSchema },
        async (request, reply) => {
            await requestPasswordReset(pool, mail, request.body.email);
            return reply.code(204).send(); // the same answer, account or not
        },
    );
}

export function registerAuthRoutes(app: FastifyInstance, pool: Pool, mail: MailContext) {
    app.addSchema({
        ...toFastifyJsonSchema(authResponseSchema),
        $id: "LoginResponse",
    });

    const signToken = createSignToken(app);

    loginRoute(app, pool, signToken);
    logoutRoute(app, pool);
    refreshRoute(app, pool, signToken);
    changePasswordRoute(app, pool, signToken);
    setPasswordRoute(app, pool, signToken);
    forgotPasswordRoute(app, pool, mail);
}
