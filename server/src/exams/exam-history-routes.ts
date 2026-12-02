import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import {
    authenticate,
    requirePasswordChanged,
    requireRole,
} from "../auth/auth-middleware";
import { Role } from "../users/user-types";
import {
    getExamAttemptDetail,
    getMyExamHistory,
    getStudentExamHistory,
} from "./exam-history-service";
import {
    getExamAttemptDetailRouteSchema,
    getMyExamHistoryRouteSchema,
    getStudentExamHistoryRouteSchema,
    type ExamHistoryQuery,
} from "./exam-history-schemas";
import type { ExamHistoryFilter } from "./exam-history-types";

function toFilter(query: ExamHistoryQuery): ExamHistoryFilter {
    return { courseId: query.courseId ?? null, lessonId: query.lessonId ?? null };
}

// GET /api/me/exam-history : the student's own attempts
function getMyExamHistoryRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Querystring: ExamHistoryQuery }>(
        "/api/me/exam-history",
        {
            schema: getMyExamHistoryRouteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Student),
            ],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub); // from the token, never from the URL
            const history = await getMyExamHistory(pool, userId, toFilter(request.query));
            return reply.code(200).send(history);
        },
    );
}

// GET /api/users/:userId/exam-history : the attempts of one student (admin)
function getStudentExamHistoryRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { userId: number }; Querystring: ExamHistoryQuery }>(
        "/api/users/:userId/exam-history",
        {
            schema: getStudentExamHistoryRouteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const history = await getStudentExamHistory(
                pool,
                request.params.userId,
                toFilter(request.query),
            );
            return reply.code(200).send(history);
        },
    );
}

// GET /api/exam-attempts/:attemptId : what the student ticked (admin only)
function getExamAttemptDetailRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { attemptId: number } }>(
        "/api/exam-attempts/:attemptId",
        {
            schema: getExamAttemptDetailRouteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const detail = await getExamAttemptDetail(pool, request.params.attemptId);
            return reply.code(200).send(detail);
        },
    );
}

export function registerExamHistoryRoutes(app: FastifyInstance, pool: Pool) {
    getMyExamHistoryRoute(app, pool);
    getStudentExamHistoryRoute(app, pool);
    getExamAttemptDetailRoute(app, pool);
}
