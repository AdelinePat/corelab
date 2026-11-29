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
    studentListCourseLessons,
    listStudentCourses,
    listCourseLessons,
} from "./course-service";
import type { NewCourse } from "./course-types";
import type { NewCourseRequest } from "./course-schemas";
import {
    getCoursesSchema,
    getCourseByIdSchema,
    getStudentCourseByIdSchema,
    getStudentCoursesSchema,
    createCourseSchema,
    getCourseLessonsSchema,
} from "./course-route-schemas";
import { CourseSchema, CourseWithLessonsSchema } from "./course-types";
import { toFastifyJsonSchema } from "../api-documentation/route-schemas";

function getCoursesRoute(app: FastifyInstance, pool: Pool) {
    app.get(
        "/api/courses",
        {
            schema: getCoursesSchema,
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
            schema: getCourseByIdSchema,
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

// TODO: test this route
function getStudentCourses(app: FastifyInstance, pool: Pool) {
    app.get(
        "/api/me/courses",
        {
            schema: getStudentCoursesSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Student),
            ],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub);
            const courses = await listStudentCourses(pool, userId);
            return reply.code(200).send(courses);
        },
    );
}

// TODO: test this route
function getStudentLessonByCourseId(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { courseId: number } }>(
        "/api/me/courses/:courseId",
        {
            schema: getStudentCourseByIdSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Student),
            ],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub);
            const courseId = request.params.courseId;
            const courseAndLessons = await studentListCourseLessons(
                pool,
                userId,
                courseId,
            );
            return reply.code(200).send(courseAndLessons);
        },
    );
}

function getCourseLessonsRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { courseId: number } }>(
        "/api/courses/:courseId/lessons",
        {
            schema: getCourseLessonsSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const lessons = await listCourseLessons(
                pool,
                request.params.courseId,
            );
            return reply.code(200).send(lessons);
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
    app.addSchema({
        ...toFastifyJsonSchema(CourseSchema),
        $id: "Course",
    });
    
    app.addSchema({
        ...toFastifyJsonSchema(CourseWithLessonsSchema),
        $id: "CourseWithLessons",
    });

    getCoursesRoute(app, pool);
    getCourseByIdRoute(app, pool);
    getCourseLessonsRoute(app, pool);
    createCourseRoute(app, pool);
    getStudentCourses(app, pool);
    getStudentLessonByCourseId(app, pool);
}
