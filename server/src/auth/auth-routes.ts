import type { Pool } from 'mysql2/promise';
import { type FastifyInstance } from 'fastify';
import type { TokenPayload } from './auth-types';
import { login } from './auth-service';
import {
    ACCESS_TOKEN_TTL,
    REFRESH_COOKIE_NAME,
    REFRESH_COOKIE_MAX_AGE_S,
} from './auth-constants';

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

            const signToken = (payload: TokenPayload) =>
                app.jwt.sign(payload, { expiresIn: ACCESS_TOKEN_TTL });

            const result = await login(pool, signToken, email, password);
            const { refreshToken, ...body } = result;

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
