import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { Pool } from 'mysql2/promise';
import RamError from './errors/ram-error';
import { HTTP_STATUS_BY_CODE } from './errors/error-by-status';
import { registerUserRoutes } from './users/user-routes';
import fastifyJwt from '@fastify/jwt';
import { type RamConfig } from './config/config';
import { registerAuthRoutes } from './auth/auth-routes';
import fastifyCookie from '@fastify/cookie';
import type { Db } from 'mongodb';
import { registerClassRoutes } from './classes/class-routes';
import { registerCourseRoutes } from './courses/course-routes';
import { registerExamRoutes } from './exams/exam-routes';

function errorHandler(app: FastifyInstance) {
    app.setErrorHandler((error, request, reply) => {
        if (error instanceof RamError) {
            if (error.cause) request.log.error(error.cause);
            const status = HTTP_STATUS_BY_CODE[error.code];
            return reply.code(status).send({
                code: error.code,
                message: error.message,
                details: error.details,
            });
        }
        // Fastify's own errors (413 too large, 415 wrong type) have a statusCode
        const fastifyError = error as FastifyError;
        const status = fastifyError.statusCode ?? 500;
        if (status >= 500) {
            request.log.error(error); // keep the real error in the logs
            return reply.code(500).send({ message: 'Internal server error' });
        }
        return reply.code(status).send({ message: fastifyError.message });
    });
}

export function buildApp(
    pool: Pool,
    mongoDb: Db,
    config: RamConfig,
    logger = true,
) {
    const app = Fastify({ logger });
    app.register(fastifyJwt, { secret: config.jwt.secret });
    app.register(fastifyCookie);

    errorHandler(app);
    app.get('/api/health', async () => ({ status: 'ok' }));
    app.get('/api/hello', async () => ({ message: 'hello world!' }));
    registerAuthRoutes(app, pool);
    registerUserRoutes(app, pool);
    registerClassRoutes(app, pool);
    registerCourseRoutes(app, pool);
    registerExamRoutes(app, pool);

    return app;
}
