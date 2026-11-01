import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import {
    createClass,
    addStudentsToClass,
    getClassWithMembers,
    getClasses,
    removeStudentsFromClass,
} from "./class-service";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "../users/user-types";

const createClassSchema = {
    body: {
        type: "object",
        required: ["name"],
        properties: {
            name: { type: "string", minLength: 1 },
        },
    },
};

const classMembersSchema = {
    params: {
        type: "object",
        required: ["classId"],
        properties: { classId: { type: "integer", minimum: 1 } },
    },
    body: {
        type: "object",
        required: ["userIds"],
        properties: {
            userIds: {
                type: "array",
                items: { type: "integer", minimum: 1 },
                minItems: 1,
                maxItems: 1000,
            },
        },
    },
};

const getClassSchema = {
    params: {
        type: "object",
        required: ["classId"],
        properties: { classId: { type: "integer", minimum: 1 } },
    },
};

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

export function registerClassRoutes(app: FastifyInstance, pool: Pool) {
    createClassRoute(app, pool);
    addStudentsToClassRoute(app, pool);
    getClassRoute(app, pool);
    getClassesRoute(app, pool);
    deleteStudentFromClassRoute(app, pool);
}
