import type { Pool } from 'mysql2/promise';
import { type FastifyInstance } from 'fastify';
import { ErrorCode } from '../errors/error-code';
import RamError from '../errors/ram-error';
import type { LoginResponseBody, TokenPayload } from './auth-types';
import { login, REFRESH_TOKEN_TTL_MS } from './auth-service';

const ACCESS_TOKEN_TTL = '15m';
const REFRESH_COOKIE_NAME = 'refreshToken';
const REFRESH_COOKIE_MAX_AGE_S = REFRESH_TOKEN_TTL_MS / 1000; // same 7 days as the service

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

export function registerAuthRoutes(app: FastifyInstance, pool: Pool) {
    app.post<{ Body: LoginBody }>(
        '/api/auth/login',
        { schema: loginSchema },
        async (request, reply) => {
            const { email, password } = request.body;

            const {
                refreshToken,
                ...body
            }: { refreshToken: string } & LoginResponseBody = await login(
                pool,
                (payload: TokenPayload) =>
                    app.jwt.sign(payload, { expiresIn: ACCESS_TOKEN_TTL }),
                email,
                password,
            );

            return reply
                .setCookie(REFRESH_COOKIE_NAME, refreshToken, {
                    httpOnly: true,
                    secure: process.env.NODE_ENV === 'production',
                    sameSite: 'strict',
                    path: '/api/auth',
                    maxAge: REFRESH_COOKIE_MAX_AGE_S,
                })
                .code(200)
                .send(body);
        },
    );
}
