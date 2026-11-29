import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "../users/user-types";
import { markLessonAsRead } from "./lesson-read-service";
import { markLessonAsReadSchema } from "./lesson-read-schemas";

// POST /api/me/lessons/:lessonId/read : the student read a lesson without exam
function markLessonAsReadRoute(app: FastifyInstance, pool: Pool) {
    app.post<{ Params: { lessonId: number } }>(
        "/api/me/lessons/:lessonId/read",
        {
            schema: markLessonAsReadSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Student),
            ],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub); // from the token, never from the URL
            const read = await markLessonAsRead(
                pool,
                userId,
                request.params.lessonId,
            );
            return reply.code(200).send(read);
        },
    );
}

export function registerLessonReadRoutes(app: FastifyInstance, pool: Pool) {
    markLessonAsReadRoute(app, pool);
}
