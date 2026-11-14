// import type { Pool } from "mysql2/promise";
// import { type FastifyInstance } from "fastify";
// import {
//     authenticate,
//     requireRole,
//     requirePasswordChanged,
// } from "../auth/auth-middleware";
// import { Role } from "../users/user-types";
// import {
//     createLesson
// } from "./lesson-service";
// import type { New } from "./lesson-types";
// import { REFRESH_COOKIE_NAME } from "../auth/auth-constants";

// export const courseIdSchema = {
//     params: {
//         type: "object",
//         required: ["courseId"],
//         properties: { courseId: { type: "integer", minimum: 1 } },
//     },
// };

// const createCourseSchema = {
//     body: {
//         type: "object",
//         required: ["title"],
//         properties: {
//             title: {
//                 type: "string",
//                 minLength: 1,
//                 maxLength: 1000,
//             },
//             description: {
//                 type: "string",
//                 minLength: 1,
//                 maxLength: 1000,
//             },
//         },
//     },
// };

// type NewCourseRequest = {
//     title: string;
//     description?: string;
// };

// function getCoursesRoute(app: FastifyInstance, pool: Pool) {
//     app.get(
//         "/api/courses",
//         {
//             onRequest: [
//                 authenticate,
//                 requirePasswordChanged,
//                 requireRole(Role.Admin),
//             ],
//         },
//         async (request, reply) => {
//             const courses = await listAllActiveCourses(pool);
//             return reply.code(200).send(courses);
//         },
//     );
// }

// function getCourseByIdRoute(app: FastifyInstance, pool: Pool) {
//     app.get<{ Params: { courseId: number } }>(
//         "/api/courses/:courseId",
//         {
//             schema: courseIdSchema,
//             onRequest: [
//                 authenticate,
//                 requirePasswordChanged,
//                 requireRole(Role.Admin),
//             ],
//         },
//         async (request, reply) => {
//             const courseId = request.params.courseId;
//             const course = await getCourseById(pool, courseId);
//             return reply.code(200).send(course);
//         },
//     );
// }

// // TODO: test this route
// function getStudentCourses(app: FastifyInstance, pool: Pool) {
//     app.get(
//         "/api/me/courses",
//         {
//             onRequest: [
//                 authenticate,
//                 requirePasswordChanged,
//                 requireRole(Role.Student),
//             ],
//         },
//         async (request, reply) => {
//             const userId = Number(request.user.sub);
//             const courses = await listStudentCourses(pool, userId);
//             return reply.code(200).send(courses);
//         },
//     );
// }

// // TODO: test this route
// function getStudentLessonByCourseId(app: FastifyInstance, pool: Pool) {
//     app.get<{ Params: { courseId: number } }>(
//         "/api/me/courses/:courseId",
//         {
//             schema: courseIdSchema,
//             onRequest: [
//                 authenticate,
//                 requirePasswordChanged,
//                 requireRole(Role.Student),
//             ],
//         },
//         async (request, reply) => {
//             const userId = Number(request.user.sub);
//             const courseId = request.params.courseId;
//             const courseAndLessons = await studentListCourseLessons(
//                 pool,
//                 userId,
//                 courseId,
//             );
//             return reply.code(200).send(courseAndLessons);
//         },
//     );
// }

// function createLessonRoute(app: FastifyInstance, pool: Pool) {
//     app.post<{ Body: NewCourseRequest }>(
//         "/api/courses",
//         {
//             schema: createCourseSchema,
//             onRequest: [
//                 authenticate,
//                 requirePasswordChanged,
//                 requireRole(Role.Admin),
//             ],
//         },
//         async (request, reply) => {
//             const newCourse: NewCourse = {
//                 title: request.body.title,
//                 description: request.body.description ?? null,
//             };
//             const course = await createLesson(pool, newCourse);
//             return reply.code(201).send(course);
//         },
//     );
// }

// export function registerLessonRoutes(app: FastifyInstance, pool: Pool) {
// }
