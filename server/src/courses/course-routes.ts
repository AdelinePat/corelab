import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "../users/user-types";
import { getCourseById, listAllActiveCourses } from "./course-service";

function getCoursesRoute(app: FastifyInstance, pool: Pool) {
    app.get(
        "/api/courses",
        {
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const courses = await listAllActiveCourses(pool);
            return reply.code(200).send(courses);
        },
    );
}

function getCourseByIdRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { courseId: number } }>(
        "/api/courses/:courseId",
        {
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const courseId = request.params.courseId;
            const course = await getCourseById(pool, courseId);
            return reply.code(200).send(course);
        },
    );
}

export function registerCourseRoutes(app: FastifyInstance, pool: Pool) {
    getCoursesRoute(app, pool);
    getCourseByIdRoute(app, pool);
}
