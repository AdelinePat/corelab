import { Db } from "mongodb";
import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "../users/user-types";
import { courseIdSchema } from "../courses/course-routes";
import type { NewLesson, Lesson, UpdateLesson } from "./lesson-types";
import { importLessonFromHtml, updateLessonMetadata, updateLessonContent } from "./lesson-service";

const importLessonSchema = {
    params: courseIdSchema.params,
    body: {
        type: "object",
        required: ["title", "position", "file"],
        properties: {
            title: { type: "string", minLength: 1, maxLength: 255 },
            position: { type: "integer", minimum: 1 },
            file: {}, // no JSON schema type exists for a Buffer; presence is enough
        },
    },
};

type ImportLessonRequest = {
    title: string;
    position: number;
    file: Buffer;
};

const lessonIdSchema = {
    params: {
        type: "object",
        required: ["lessonId"],
        properties: {
            lessonId: {
                type: "integer",
                minimum: 1,
            },
        },
    },
};

const updateLessonSchema = {
    ...lessonIdSchema,
    body: {
        type: "object",
        additionalProperties: false,
        required: ["courseId", "title", "position"],
        properties: {
            courseId: { type: "integer", minimum: 1 },
            title: {
                type: "string",
                minLength: 1,
                maxLength: 255,
            },
            position: { type: "integer", minimum: 1 },
        },
    },
};

function importLessonRoute(app: FastifyInstance, pool: Pool, db: Db) {
    app.post<{ Params: { courseId: number }; Body: ImportLessonRequest }>(
        "/api/courses/:courseId/lessons/import",
        {
            schema: importLessonSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const { title, position, file } = request.body;
            const html = new TextDecoder().decode(file); // bytes to text
            const lesson: NewLesson = {
                courseId: request.params.courseId,
                title,
                position,
            };
            const created = await importLessonFromHtml(pool, db, lesson, html);
            return reply.code(201).send(created);
        },
    );
}

function updateLessonRoute(app: FastifyInstance, pool: Pool) {
    app.put<{
        Params: { lessonId: number };
        Body: UpdateLesson;
    }>(
        "/api/lessons/:lessonId",
        {
            schema: updateLessonSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const lesson: Lesson = {
                id: request.params.lessonId,
                courseId: request.body.courseId,
                title: request.body.title,
                position: request.body.position,
            };
            const updated = await updateLessonMetadata(pool, lesson);

            return reply.code(200).send(updated);
        },
    );
}

const updateLessonContentSchema = {
    ...lessonIdSchema,
    body: { type: "array", maxItems: 1000 }, // shape and size only, zod does the rest
};

function updateLessonContentRoute(app: FastifyInstance, pool: Pool, db: Db) {
    app.put<{ Params: { lessonId: number }; Body: unknown }>(
        "/api/lessons/:lessonId/content",
        {
            schema: updateLessonContentSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const content = await updateLessonContent(
                pool,
                db,
                request.params.lessonId,
                request.body,
            );
            return reply.code(200).send(content);
        },
    );
}

export function registerLessonRoutes(app: FastifyInstance, pool: Pool, db: Db) {
    importLessonRoute(app, pool, db);
    updateLessonRoute(app, pool);
    updateLessonContentRoute(app, pool, db)
}
