import { Db } from "mongodb";
import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "../users/user-types";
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
    importLessonSchema,
    updateLessonSchema,
    updateLessonContentSchema,
    getLessonSchema,
    studentGetLessonSchema,
} from "./lesson-route-schemas";
import { toFastifyJsonSchema } from "../api-documentation/route-schemas";
import {
    LessonSchema,
    LessonAndContentSchema,
    LessonContentDocumentSchema,
} from "./lesson-types";
import { lessonContentSchema } from "./lessons-content/lesson-content-schema";
import {
    lessonHeadingLevelSchema,
    lessonInlineTextSchema,
    lessonInlineLineBreakSchema,
    lessonInlineLinkSchema,
    lessonInlineFormattingSchema,
    lessonInlineNodeSchema,
    lessonParagraphSchema,
    lessonHeadingSchema,
    lessonImageSchema,
    lessonVideoSourceSchema,
    lessonVideoSchema,
    lessonIframeSchema,
    lessonCodeBlockSchema,
    lessonListItemSchema,
    lessonListSchema,
    lessonTableCellSchema,
    lessonTableRowSchema,
    lessonTableSchema,
    lessonBlockSchema,
} from "./lessons-content/lesson-content-schema";
type ImportLessonRequest = {
    title: string;
    position: number;
    file: Buffer;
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

function registerSchema(app: FastifyInstance) {
    app.addSchema({
        ...toFastifyJsonSchema(LessonSchema),
        $id: "LessonMetadata",
    });
    app.addSchema({
        ...toFastifyJsonSchema(LessonContentDocumentSchema),
        $id: "LessonContentDocument",
    });
    app.addSchema({
        ...toFastifyJsonSchema(LessonAndContentSchema),
        $id: "LessonMetadataAndContent",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonContentSchema),
        $id: "lessonContent",
    });

    app.addSchema({
        ...toFastifyJsonSchema(lessonHeadingLevelSchema),
        $id: "lessonHeadingLevel",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonInlineTextSchema),
        $id: "lessonInlineText",
    });

    app.addSchema({
        ...toFastifyJsonSchema(lessonInlineLineBreakSchema),
        $id: "lessonInlineLineBreak",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonInlineLinkSchema),
        $id: "lessonInlineLink",
    });

    app.addSchema({
        ...toFastifyJsonSchema(lessonInlineFormattingSchema),
        $id: "lessonInlineFormatting",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonInlineNodeSchema),
        $id: "lessonInlineNode",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonParagraphSchema),
        $id: "lessonParagraph",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonHeadingSchema),
        $id: "lessonHeading",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonImageSchema),
        $id: "lessonImage",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonVideoSourceSchema),
        $id: "lessonVideoSource",
    });

    app.addSchema({
        ...toFastifyJsonSchema(lessonVideoSchema),
        $id: "lessonVideo",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonIframeSchema),
        $id: "lessonIframe",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonCodeBlockSchema),
        $id: "lessonCodeBlock",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonListItemSchema),
        $id: "lessonListItem",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonListSchema),
        $id: "lessonList",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonTableCellSchema),
        $id: "lessonTableCell",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonTableRowSchema),
        $id: "lessonTableRow",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonTableSchema),
        $id: "lessonTable",
    });
    app.addSchema({
        ...toFastifyJsonSchema(lessonBlockSchema),
        $id: "lessonBlock",
    });
}

export function registerLessonRoutes(app: FastifyInstance, pool: Pool, db: Db) {
    registerSchema(app);

    importLessonRoute(app, pool, db);
    updateLessonRoute(app, pool);
    updateLessonContentRoute(app, pool, db);
    getLessonRoute(app, pool, db);
    studentGetLessonRoute(app, pool, db);
}
