import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import {
    createClass,
    addStudentsToClass,
    getClassWithMembers,
    getClasses,
    removeStudentsFromClass,
    editClass,
} from "./class-service";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "../users/user-types";
import {
    createClassSchema,
    classMembersSchema,
    classCoursesSchema,
    getClassSchema,
    getClassesSchema,
    setLessonReleaseSchema,
    getCoursesByClassSchema,
    getLessonsOfCourseForClassSchema,
    updateClassSchema,
} from "./class-route-schemas";
import {
    assignCoursesToClass,
    listCoursesByClassId,
    adminListCourseLessons,
    removeCoursesFromClass,
    setLessonRelease,
} from "../courses/course-service";
import { LessonReleaseSchema } from "../lessons/lesson-types";
import { ClassRoomSchema, ClassRoomAndMembersSchema } from "./class-schemas";
import { toFastifyJsonSchema } from "../api-documentation/route-schemas";

function createClassRoute(app: FastifyInstance, pool: Pool) {
    app.post<{ Body: { name: string } }>(
        "/api/classes",
        {
            schema: createClassSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const classroom = await createClass(pool, request.body.name);
            return reply.code(201).send(classroom);
        },
    );
}

function editClassRoute(app: FastifyInstance, pool: Pool) {
    app.put<{ Params: { classId: number }; Body: { name: string } }>(
        "/api/classes/:classId",
        {
            schema: updateClassSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const classId = request.params.classId;
            const name = request.body.name;
            const classroom = await editClass(pool, { id: classId, name });
            return reply.code(200).send(classroom);
        },
    );
}

function addStudentsToClassRoute(app: FastifyInstance, pool: Pool) {
    app.post<{ Params: { classId: number }; Body: { userIds: number[] } }>(
        "/api/classes/:classId/members",
        {
            schema: classMembersSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const classId = request.params.classId;
            await addStudentsToClass(pool, classId, request.body.userIds);
            return reply.code(204).send();
        },
    );
}

function deleteStudentFromClassRoute(app: FastifyInstance, pool: Pool) {
    app.delete<{ Params: { classId: number }; Body: { userIds: number[] } }>(
        "/api/classes/:classId/members",
        {
            schema: classMembersSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const classId = request.params.classId;
            await removeStudentsFromClass(pool, classId, request.body.userIds);
            return reply.code(204).send();
        },
    );
}

function getClassRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { classId: number } }>(
        "/api/classes/:classId",
        {
            schema: getClassSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const classId = request.params.classId;
            const classroomAndMembers = await getClassWithMembers(
                pool,
                classId,
            );
            return reply.code(200).send(classroomAndMembers);
        },
    );
}

function getClassesRoute(app: FastifyInstance, pool: Pool) {
    app.get(
        "/api/classes",
        {
            schema: getClassesSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const classrooms = await getClasses(pool);
            return reply.code(200).send(classrooms);
        },
    );
}

function assignCoursesToClassRoute(app: FastifyInstance, pool: Pool) {
    app.post<{ Params: { classId: number }; Body: { courseIds: number[] } }>(
        "/api/classes/:classId/courses",
        {
            schema: classCoursesSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const classId = request.params.classId;
            await assignCoursesToClass(pool, classId, request.body.courseIds);
            return reply.code(204).send();
        },
    );
}

function deleteCoursesFromClassRoute(app: FastifyInstance, pool: Pool) {
    app.delete<{ Params: { classId: number }; Body: { courseIds: number[] } }>(
        "/api/classes/:classId/courses",
        {
            schema: classCoursesSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const classId = request.params.classId;
            await removeCoursesFromClass(pool, classId, request.body.courseIds);
            return reply.code(204).send();
        },
    );
}

function getCoursesByClassRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { classId: number } }>(
        "/api/classes/:classId/courses",
        {
            schema: getCoursesByClassSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const classId = request.params.classId;
            const courses = await listCoursesByClassId(pool, classId);
            return reply.code(200).send(courses);
        },
    );
}

function getLessonsOfCourseForClassRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Params: { classId: number; courseId: number } }>(
        "/api/classes/:classId/courses/:courseId/lessons",
        {
            schema: getLessonsOfCourseForClassSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const classId = request.params.classId;
            const courseId = request.params.courseId;
            const courses = await adminListCourseLessons(
                pool,
                courseId,
                classId,
            );
            return reply.code(200).send(courses);
        },
    );
}

function setLessonReleaseRoute(app: FastifyInstance, pool: Pool) {
    app.put<{
        Params: { classId: number; lessonId: number };
        Body: { availableFrom: string | null };
    }>(
        "/api/classes/:classId/lessons/:lessonId/release",
        {
            schema: setLessonReleaseSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const { classId, lessonId } = request.params;
            const { availableFrom } = request.body;
            const release = await setLessonRelease(
                pool,
                classId,
                lessonId,
                availableFrom === null ? null : new Date(availableFrom),
            );
            return reply.code(200).send(release);
        },
    );
}

export function registerClassRoutes(app: FastifyInstance, pool: Pool) {
    app.addSchema({
        ...toFastifyJsonSchema(ClassRoomSchema),
        $id: "ClassRoom",
    });
    app.addSchema({
        ...toFastifyJsonSchema(ClassRoomAndMembersSchema),
        $id: "ClassRoomAndMembers",
    });
    app.addSchema({
        ...toFastifyJsonSchema(LessonReleaseSchema),
        $id: "LessonRelease",
    });

    createClassRoute(app, pool);
    addStudentsToClassRoute(app, pool);
    getClassRoute(app, pool);
    getClassesRoute(app, pool);
    deleteStudentFromClassRoute(app, pool);
    assignCoursesToClassRoute(app, pool);
    deleteCoursesFromClassRoute(app, pool);
    getCoursesByClassRoute(app, pool);
    getLessonsOfCourseForClassRoute(app, pool);
    setLessonReleaseRoute(app, pool);
    editClassRoute(app, pool);
}
