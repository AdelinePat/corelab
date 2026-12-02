import Fastify from "fastify";
import type { FastifyError, FastifyInstance } from "fastify";
import multipart from "@fastify/multipart";
import fastifyJwt from "@fastify/jwt";
import fastifyCookie from "@fastify/cookie";
import fastifyWebsocket from "@fastify/websocket";
import type { Pool } from "mysql2/promise";
import { Db } from "mongodb";
import type { RamConfig } from "./config/config";
import { NO_MAIL, type MailContext } from "./mail/mailer";
import RamError from "./errors/ram-error";
import { HTTP_STATUS_BY_CODE } from "./errors/error-by-status";
import { registerUserRoutes } from "./users/user-routes";
import { registerAuthRoutes } from "./auth/auth-routes";
import { registerClassRoutes } from "./classes/class-routes";
import { registerCourseRoutes } from "./courses/course-routes";
import { registerLessonRoutes } from "./lessons/lesson-routes";
import { registerLessonDuplicateRoutes } from "./lessons/lesson-duplicate-routes";
import { registerLessonDraftRoutes } from "./lessons/lesson-draft-routes";
import { registerExamRoutes } from "./exams/exam-routes";
import { registerExamHistoryRoutes } from "./exams/exam-history-routes";
import { registerProgressRoutes } from "./progress/progress-routes";
import { registerLessonReadRoutes } from "./progress/lesson-read-routes";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import {
    jsonSchemaTransform,
    jsonSchemaTransformObject,
    validatorCompiler,
    serializerCompiler,
} from "@fastify/type-provider-zod";
import { registerNotificationRoutes } from "./notifications/notification-routes";
import { MAX_TOKEN_LENGTH } from "./notifications/notification-constants";
import fastifyStatic from "@fastify/static";
import path from "node:path";

export const MAX_UPLOAD_BYTES = 1_000_000;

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
            return reply.code(500).send({ message: "Internal server error" });
        }
        return reply.code(status).send({ message: fastifyError.message });
    });
}

function registerSwagger(app: FastifyInstance) {
    app.register(swagger, {
        openapi: {
            info: { title: "CoreLab API", version: "1.0.0" },
            components: {
                securitySchemes: {
                    bearerAuth: {
                        type: "http",
                        scheme: "bearer",
                        bearerFormat: "JWT",
                    },
                },
            },
        },
        transform: jsonSchemaTransform,
        transformObject: jsonSchemaTransformObject,
        // without this, shared schemas get named "def-0", "def-1"...
        refResolver: {
            buildLocalReference: (json, _b, _f, i) =>
                (json.$id as string) ?? `def-${i}`,
        },
    });
    app.register(swaggerUi, { routePrefix: "/api/docs" });
}

async function registerRoutes(
    api: FastifyInstance,
    pool: Pool,
    mongoDb: Db,
    mail: MailContext,
) {
    registerAuthRoutes(api, pool, mail);
    registerUserRoutes(api, pool, mail);
    registerClassRoutes(api, pool);
    registerCourseRoutes(api, pool);
    registerLessonRoutes(api, pool, mongoDb);
    registerLessonDuplicateRoutes(api, pool, mongoDb);
    registerLessonDraftRoutes(api, pool, mongoDb);
    registerExamRoutes(api, pool, mail);
    registerExamHistoryRoutes(api, pool);
    registerProgressRoutes(api, pool);
    registerLessonReadRoutes(api, pool);
    registerNotificationRoutes(api);
}
function registerFrontStatic(app: FastifyInstance) {
    app.register(fastifyStatic, {
        root: path.join(import.meta.dirname, "../public"),
    });

    // React Router handles URLs like /lessons/3 in the browser,
    // so unknown non-API URLs must return index.html
    app.setNotFoundHandler((req, reply) => {
        if (req.url.startsWith("/api"))
            return reply.code(404).send({ error: "Not found" });
        return reply.sendFile("index.html");
    });
}
// config: only the JWT secret is read here. mail: the real mailer in server.ts; the tests
// that do not send emails leave it out (NO_MAIL: every send fails, nothing is sent by mistake).
export function buildApp(
    pool: Pool,
    mongoDb: Db,
    jwtConfig: Pick<RamConfig, "jwt">,
    logger = true,
    mail: MailContext = NO_MAIL,
    https?: {
        key: Buffer;
        cert: Buffer;
    },
) {
    const app = Fastify({
        logger,
        ...(https ? { https } : {}),
        ajv: {
            customOptions: {
                removeAdditional: false,
            },
        },
    });
    app.register(fastifyJwt, { secret: jwtConfig.jwt.secret });
    app.register(fastifyCookie);
    app.register(multipart, {
        attachFieldsToBody: "keyValues",
        limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    });
    // the client only sends one small auth message: refuse anything bigger
    app.register(fastifyWebsocket, {
        options: { maxPayload: MAX_TOKEN_LENGTH + 100 },
    });

    registerSwagger(app);
    errorHandler(app);
    app.register(async (api) => {
        registerFrontStatic(api);
        api.setValidatorCompiler(validatorCompiler);
        api.setSerializerCompiler(serializerCompiler);
        registerRoutes(api, pool, mongoDb, mail);
    });

    return app;
}
