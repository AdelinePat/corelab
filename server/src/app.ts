import Fastify from "fastify";
import type { FastifyError, FastifyInstance } from "fastify";
import multipart from "@fastify/multipart";
import fastifyJwt from "@fastify/jwt";
import fastifyCookie from "@fastify/cookie";
import fastifyWebsocket from "@fastify/websocket";
import type { Pool } from "mysql2/promise";
import type { Db } from "mongodb";
import type { RamConfig } from "./config/config";
import RamError from "./errors/ram-error";
import { HTTP_STATUS_BY_CODE } from "./errors/error-by-status";
import { registerUserRoutes } from "./users/user-routes";
import { registerAuthRoutes } from "./auth/auth-routes";
import { registerClassRoutes } from "./classes/class-routes";
import { registerCourseRoutes } from "./courses/course-routes";
import { registerLessonRoutes } from "./lessons/lesson-routes";
import { registerExamRoutes } from "./exams/exam-routes";
import { registerProgressRoutes } from "./progress/progress-routes";
import { registerNotificationRoutes } from "./notifications/notification-routes";
import { MAX_TOKEN_LENGTH } from "./notifications/notification-auth";

export const MAX_UPLOAD_BYTES = 1_000_000;

function errorHandler(app: FastifyInstance) {
    app.setErrorHandler((error, request, reply) => {
        if (error instanceof RamError) {
            if (error.cause) request.log.error(error.cause);
            const status = HTTP_STATUS_BY_CODE[error.code];
            MAX_UPLOAD_BYTES;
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
            return reply.code(500).send({ message: "Internal server error" });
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
    const app = Fastify({
        logger,
        ajv: {
            customOptions: {
                removeAdditional: false,
            },
        },
    });
    app.register(fastifyJwt, { secret: config.jwt.secret });
    app.register(fastifyCookie);
    app.register(multipart, {
        attachFieldsToBody: "keyValues",
        limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    });
    // the client only sends one small auth message: refuse anything bigger
    app.register(fastifyWebsocket, {
        options: { maxPayload: MAX_TOKEN_LENGTH + 100 },
    });

    errorHandler(app);
    app.get("/api/health", async () => ({ status: "ok" }));
    app.get("/api/hello", async () => ({ message: "hello world!" }));
    registerAuthRoutes(app, pool);
    registerUserRoutes(app, pool);
    registerClassRoutes(app, pool);
    registerCourseRoutes(app, pool);
    registerLessonRoutes(app, pool, mongoDb);
    registerExamRoutes(app, pool);
    registerProgressRoutes(app, pool);
    // WebSocket routes must be declared once the websocket plugin is loaded
    app.register(async (instance) => registerNotificationRoutes(instance));

    return app;
}

