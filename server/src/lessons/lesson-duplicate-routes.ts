import type { Db } from "mongodb";
import type { Pool } from "mysql2/promise";
import type { FastifyInstance } from "fastify";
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
    DuplicateLessonBodySchema,
    DuplicatedLessonSchema,
    type DuplicateLessonBody,
} from "./lesson-duplicate-types";
import { duplicateLesson } from "./lesson-duplicate-service";

export const duplicateLessonSchema = routeSchema({
    tags: ["Lessons"],
    summary: "Duplicate a lesson",
    description:
        "Copy a lesson (content and current MCQ) into a course, the same course when courseId is left out. " +
        "The copy is titled '<title> (copy)' and placed last. Release dates, reads and attempts are not copied.",
    roles: [Role.Admin],
    params: LessonParamsSchema,
    body: DuplicateLessonBodySchema,
    response: {
        201: DuplicatedLessonSchema,
        400: ErrorResponseSchema,
        404: ErrorResponseSchema,
        409: ErrorResponseSchema,
    },
});

export function registerLessonDuplicateRoutes(
    app: FastifyInstance,
    pool: Pool,
    db: Db,
) {
    app.post<{
        Params: { lessonId: number };
        Body: DuplicateLessonBody;
    }>(
        "/api/lessons/:lessonId/duplicate",
        {
            schema: duplicateLessonSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const copy = await duplicateLesson(
                pool,
                db,
                request.params.lessonId,
                request.body.courseId,
            );
            return reply.code(201).send(copy);
        },
    );
}
