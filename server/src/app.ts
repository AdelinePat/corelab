import Fastify from "fastify";
import type { FastifyError, FastifyInstance } from "fastify";
import multipart from "@fastify/multipart";
import fastifyJwt from "@fastify/jwt";
import fastifyCookie from "@fastify/cookie";
import type { Pool } from "mysql2/promise";
import { Db } from "mongodb";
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
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import {
    jsonSchemaTransform,
    jsonSchemaTransformObject,
    validatorCompiler,
    serializerCompiler,
} from "@fastify/type-provider-zod";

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

async function registerRoutes(api: FastifyInstance, pool: Pool, mongoDb: Db) {
    registerAuthRoutes(api, pool);
    registerUserRoutes(api, pool);
    registerClassRoutes(api, pool);
    registerCourseRoutes(api, pool);
    registerLessonRoutes(api, pool, mongoDb);
    registerExamRoutes(api, pool);
    registerProgressRoutes(api, pool);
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

    registerSwagger(app);
    errorHandler(app);
    app.register(async (api) => {
        // api.setValidatorCompiler<z.ZodType>(
        //     ({ schema, method, url, httpPart }) => {
        //         console.log("VALIDATOR COMPILER CALLED", {
        //             method,
        //             url,
        //             httpPart,
        //             hasSafeParse:
        //                 typeof (schema as z.ZodType).safeParse === "function",
        //         });

        //         return validatorCompiler({
        //             schema: schema as z.ZodType,
        //             method,
        //             url,
        //             httpPart,
        //         });
        //     },
        // );
        api.setValidatorCompiler(validatorCompiler);
        api.setSerializerCompiler(serializerCompiler);
        registerRoutes(api, pool, mongoDb);
    });

    return app;
}
