import { Db } from "mongodb";
import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "../users/user-types";
import { CourseParamsSchema } from "../courses/course-schemas";
import type {
    NewLesson,
    Lesson,
    UpdateLesson,
    UpdateLessonContent,
} from "./lesson-types";
import {
    importLessonFromHtml,
    updateLessonMetadata,
    updateLessonContent,
    getLesson,
    studentGetLesson,
} from "./lesson-service";
import RamError from "../errors/ram-error";
import { ErrorCode } from "../errors/error-code";
import {
    LessonParamsSchema,
    StudentLessonParamsSchema,
    ImportLessonBodySchema,
    UpdateLessonBodySchema,
    UpdateLessonContentSchema,
} from "./lesson-schemas";
import {
    importLessonSchema,
    updateLessonSchema,
    updateLessonContentSchema,
    getLessonSchema,
    studentGetLessonSchema,
} from "./lesson-route-schemas";
// const importLessonSchema = {
//     params: CourseParamsSchema,
//     body: {
//         type: "object",
//         required: ["title", "position", "file"],
//         properties: {
//             title: { type: "string", minLength: 1, maxLength: 255 },
//             position: { type: "integer", minimum: 1 },
//             file: {}, // no JSON schema type exists for a Buffer; presence is enough
//         },
//     },
// };

type ImportLessonRequest = {
    title: string;
    position: number;
    file: Buffer;
};

// const lessonIdSchema = {
//     params: {
//         type: "object",
//         required: ["lessonId"],
//         properties: {
//             lessonId: {
//                 type: "integer",
//                 minimum: 1,
//             },
//         },
//     },
// };

// const updateLessonSchema = {
//     ...lessonIdSchema,
//     body: {
//         type: "object",
//         additionalProperties: false,
//         required: ["courseId", "title", "position"],
//         properties: {
//             courseId: { type: "integer", minimum: 1 },
//             title: {
//                 type: "string",
//                 minLength: 1,
//                 maxLength: 255,
//             },
//             position: { type: "integer", minimum: 1 },
//         },
//     },
// };

// const updateLessonContentSchema = {
//     ...lessonIdSchema,
//     body: {
//         type: "object",
//         additionalProperties: false,
//         required: ["schemaVersion", "updatedAt", "blocks"],
//         properties: {
//             schemaVersion: { type: "integer", minimum: 1 },
//             updatedAt: { type: ["string", "null"], format: "date-time" },
//             blocks: { type: "array", maxItems: 1000 }, // size only, zod does the rest
//         },
//     },
// };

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

            if (!Buffer.isBuffer(file)) {
                throw new RamError(
                    ErrorCode.UnsupportedMediaType,
                    'The "file" field must be an uploaded HTML file',
                );
            }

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

function updateLessonContentRoute(app: FastifyInstance, pool: Pool, db: Db) {
    app.put<{ Params: { lessonId: number }; Body: UpdateLessonContent }>(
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

function getLessonRoute(app: FastifyInstance, pool: Pool, db: Db) {
    app.get<{ Params: { lessonId: number } }>(
        "/api/lessons/:lessonId",
        {
            schema: getLessonSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const lesson = await getLesson(pool, db, request.params.lessonId);
            return reply.code(200).send(lesson);
        },
    );
}

// const studentLessonSchema = {
//     params: {
//         type: "object",
//         required: ["courseId", "lessonId"],
//         properties: {
//             courseId: { type: "integer", minimum: 1 },
//             lessonId: { type: "integer", minimum: 1 },
//         },
//     },
// };

function studentGetLessonRoute(app: FastifyInstance, pool: Pool, db: Db) {
    app.get<{ Params: { courseId: number; lessonId: number } }>(
        "/api/me/courses/:courseId/lessons/:lessonId",
        {
            schema: studentGetLessonSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Student),
            ],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub); // always from the token, never from the URL
            const { courseId, lessonId } = request.params;
            const lesson = await studentGetLesson(
                pool,
                db,
                userId,
                courseId,
                lessonId,
            );
            return reply.code(200).send(lesson);
        },
    );
}

export function registerLessonRoutes(app: FastifyInstance, pool: Pool, db: Db) {
    importLessonRoute(app, pool, db);
    updateLessonRoute(app, pool);
    updateLessonContentRoute(app, pool, db);
    getLessonRoute(app, pool, db);
    studentGetLessonRoute(app, pool, db);
}
