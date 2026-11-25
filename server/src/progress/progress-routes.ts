import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "../users/user-types";
import {
    getClassProgress,
    getMyCourseProgress,
    getMyProgress,
    getStudentProgress,
} from "./progress-service";
import {
    getMyProgressSchema,
    getMyCourseProgressSchema,
    getClassProgressSchema,
    getStudentProgressSchema,
} from "./progress-schemas";
import { toFastifyJsonSchema } from "../api-documentation/route-schemas";
import {
    CourseProgressSummarySchema,
    CourseProgressSchema,
    ClassProgressSchema,
    StudentProgressSchema,
} from "./progress-types";

// GET /api/me/progress : dashboard, passed / total / percent for each of my courses
function getMyProgressRoute(app: FastifyInstance, pool: Pool) {
    app.get(
        "/api/me/progress",
        {
            schema: getMyProgressSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Student),
            ],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub); // the student id comes from the token, never from the URL
            const progress = await getMyProgress(pool, userId);
            return reply.code(200).send(progress);
        },
    );
}

// GET /api/me/courses/:courseId/progress : one of my courses, lesson by lesson
function getMyCourseProgressRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { courseId: number } }>(
        "/api/me/courses/:courseId/progress",
        {
            schema: getMyCourseProgressSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Student),
            ],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub);
            const progress = await getMyCourseProgress(
                pool,
                userId,
                request.params.courseId,
            );
            return reply.code(200).send(progress);
        },
    );
}

// GET /api/classes/:classId/progress : every student of the class, passed / total per course
function getClassProgressRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { classId: number } }>(
        "/api/classes/:classId/progress",
        {
            schema: getClassProgressSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const progress = await getClassProgress(
                pool,
                request.params.classId,
            );
            return reply.code(200).send(progress);
        },
    );
}

// GET /api/users/:userId/progress : one student, every course, lesson by lesson
function getStudentProgressRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { userId: number } }>(
        "/api/users/:userId/progress",
        {
            schema: getStudentProgressSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const progress = await getStudentProgress(
                pool,
                request.params.userId,
            );
            return reply.code(200).send(progress);
        },
    );
}

export function registerProgressRoutes(app: FastifyInstance, pool: Pool) {
    app.addSchema({
        ...toFastifyJsonSchema(CourseProgressSummarySchema),
        $id: "CourseProgressSummary",
    });
    app.addSchema({
        ...toFastifyJsonSchema(CourseProgressSchema),
        $id: "CourseProgress",
    });
    app.addSchema({
        ...toFastifyJsonSchema(ClassProgressSchema),
        $id: "ClassProgress",
    });
    app.addSchema({
        ...toFastifyJsonSchema(StudentProgressSchema),
        $id: "StudentProgress",
    });

    getMyProgressRoute(app, pool);
    getMyCourseProgressRoute(app, pool);
    getClassProgressRoute(app, pool);
    getStudentProgressRoute(app, pool);
}
