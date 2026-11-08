import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "../users/user-types";
import {
    createCourse,
    getCourseById,
    listAllActiveCourses,
} from "./course-service";
import type { NewCourse } from "./course-types";

const createCourseSchema = {
    body: {
        type: "object",
        required: ["title"],
        properties: {
            title: {
                type: "string",
                minLength: 1,
                maxLength: 1000,
            },
            description: {
                type: "string",
                minLength: 1,
                maxLength: 1000,
            },
        },
    },
};

type NewCourseRequest = {
    title: string;
    description?: string;
};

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

function createCourseRoute(app: FastifyInstance, pool: Pool) {
    app.post<{ Body: NewCourseRequest }>(
        "/api/courses",
        {
            schema: createCourseSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const newCourse: NewCourse = {
                title: request.body.title,
                description: request.body.description ?? null,
            };
            const course = await createCourse(pool, newCourse);
            return reply.code(201).send(course);
        },
    );
}

export function registerCourseRoutes(app: FastifyInstance, pool: Pool) {
    getCoursesRoute(app, pool);
    getCourseByIdRoute(app, pool);
    createCourseRoute(app, pool);
}
