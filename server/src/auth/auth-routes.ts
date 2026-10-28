import type { Pool } from 'mysql2/promise';
import { type FastifyInstance } from 'fastify';
import type { TokenPayload } from './auth-types';
import { login, logout, refresh } from './auth-service';
import {
    ACCESS_TOKEN_TTL,
    REFRESH_COOKIE_NAME,
    REFRESH_COOKIE_MAX_AGE_S,
} from './auth-constants';

export const REFRESH_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/auth',
} as const;

type LoginBody = { email: string; password: string };

const loginSchema = {
    body: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
            email: { type: 'string', minLength: 1 },
            password: { type: 'string', minLength: 1, maxLength: 1024 },
        },
    },
};

function loginRoute(app: FastifyInstance, pool: Pool) {
    app.post<{ Body: LoginBody }>(
        '/api/auth/login',
        { schema: loginSchema },
        async (request, reply) => {
            const { email, password } = request.body;

            const signToken = (payload: TokenPayload) =>
                app.jwt.sign(payload, { expiresIn: ACCESS_TOKEN_TTL });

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
    app.post('/api/auth/logout', async (request, reply) => {
        const refreshToken = request.cookies[REFRESH_COOKIE_NAME];

        await logout(pool, refreshToken);

        return reply
            .clearCookie(REFRESH_COOKIE_NAME, REFRESH_COOKIE_OPTIONS)
            .code(204)
            .send();
    });
}

function refreshRoute(app: FastifyInstance, pool: Pool) {
    app.post('/api/auth/refresh', async (request, reply) => {
        const oldRefreshToken = request.cookies[REFRESH_COOKIE_NAME];

        const signToken = (payload: TokenPayload) =>
            app.jwt.sign(payload, { expiresIn: ACCESS_TOKEN_TTL });

        const result = await refresh(pool, signToken, oldRefreshToken);
        const { refreshToken: newRefreshToken, ...body } = result;

        return reply
            .setCookie(REFRESH_COOKIE_NAME, newRefreshToken, {
                ...REFRESH_COOKIE_OPTIONS,
                maxAge: REFRESH_COOKIE_MAX_AGE_S,
            })
            .code(200)
            .send(body);
    });
}

export function registerAuthRoutes(app: FastifyInstance, pool: Pool) {
    loginRoute(app, pool);
    logoutRoute(app, pool);
    refreshRoute(app, pool);
}
