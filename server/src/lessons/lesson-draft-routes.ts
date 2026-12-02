import type { Db } from "mongodb";
import type { Pool } from "mysql2/promise";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
    authenticate,
    requirePasswordChanged,
    requireRole,
} from "../auth/auth-middleware";
import { routeSchema } from "../api-documentation/route-schemas";
import { ErrorResponseSchema } from "../api-documentation/error-response-schema";
import { Role } from "../users/user-types";
import { LessonParamsSchema } from "./lesson-schemas";
import {
    LessonDraftSchema,
    SaveLessonDraftBodySchema,
    type SaveLessonDraftBody,
} from "./lesson-draft-types";
import { discardDraft, getLessonDraft, saveDraft } from "./lesson-draft-service";

const tag = "Lesson drafts";

export const getLessonDraftSchema = routeSchema({
    tags: [tag],
    summary: "Get the draft of a lesson",
    description: "The unpublished changes of the lesson content. 404 when the lesson has no draft.",
    roles: [Role.Admin],
    params: LessonParamsSchema,
    response: {
        200: LessonDraftSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
    },
});

export const saveLessonDraftSchema = routeSchema({
    tags: [tag],
    summary: "Save the draft of a lesson",
    description:
        "Autosave of the editor: creates or replaces the draft. Students keep seeing the published content. " +
        "baseUpdatedAt = updatedAt of the published content the draft started from.",
    roles: [Role.Admin],
    params: LessonParamsSchema,
    body: SaveLessonDraftBodySchema,
    response: {
        200: LessonDraftSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
        422: ErrorResponseSchema,
    },
});

export const discardLessonDraftSchema = routeSchema({
    tags: [tag],
    summary: "Discard the draft of a lesson",
    description: "Deletes the draft (also done after publishing). 204 even when there was no draft.",
    roles: [Role.Admin],
    params: LessonParamsSchema,
    response: {
        204: z.null(),
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
    },
});

type LessonParams = { lessonId: number };

export function registerLessonDraftRoutes(app: FastifyInstance, pool: Pool, db: Db) {
    app.get<{ Params: LessonParams }>(
        "/api/lessons/:lessonId/draft",
        { schema: getLessonDraftSchema, onRequest: [authenticate, requirePasswordChanged, requireRole(Role.Admin)] },
        async (request, reply) => {
            const draft = await getLessonDraft(pool, db, request.params.lessonId);
            return reply.code(200).send(draft);
        },
    );

    app.put<{ Params: LessonParams; Body: SaveLessonDraftBody }>(
        "/api/lessons/:lessonId/draft",
        { schema: saveLessonDraftSchema, onRequest: [authenticate, requirePasswordChanged, requireRole(Role.Admin)] },
        async (request, reply) => {
            const draft = await saveDraft(pool, db, request.params.lessonId, request.body);
            return reply.code(200).send(draft);
        },
    );

    app.delete<{ Params: LessonParams }>(
        "/api/lessons/:lessonId/draft",
        { schema: discardLessonDraftSchema, onRequest: [authenticate, requirePasswordChanged, requireRole(Role.Admin)] },
        async (request, reply) => {
            await discardDraft(pool, db, request.params.lessonId);
            return reply.code(204).send();
        },
    );
}
