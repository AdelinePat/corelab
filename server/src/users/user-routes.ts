import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import { importUsersFromCsv, listUsers, getMyProfile } from "./user-service";
import { ErrorCode } from "../errors/error-code";
import RamError from "../errors/ram-error";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "./user-types";

const importUsersSchema = {
    body: {
        type: "object",
        required: ["file"],
        properties: {
            file: {}, // no JSON schema type exists for a Buffer; presence is enough
        },
    },
};

type ImportUsersRequest = {
    file: Buffer;
};

const listUsersSchema = {
    querystring: {
        type: "object",
        additionalProperties: false,
        properties: {
            role: {
                type: "string",
                enum: Object.values(Role),
            },
        },
    },
};

type ListUsersQuery = {
    role?: Role;
};

function importUser(app: FastifyInstance, pool: Pool) {
    app.post<{ Body: ImportUsersRequest }>(
        "/api/users/import",
        {
            schema: importUsersSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const { file } = request.body;

            if (!Buffer.isBuffer(file)) {
                throw new RamError(
                    ErrorCode.UnsupportedMediaType,
                    'The "file" field must be an uploaded CSV file',
                );
            }

            const csv = new TextDecoder().decode(file); // bytes to text

            const result = await importUsersFromCsv(pool, csv);

            return reply.code(201).send(result);
        },
    );
}

function getUsersRoute(app: FastifyInstance, pool: Pool) {
    app.get<{ Querystring: ListUsersQuery }>(
        "/api/users",
        {
            schema: listUsersSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const users = await listUsers(pool, request.query.role);
            return reply.code(200).send(users);
        },
    );
}

function getMyProfileRoute(app: FastifyInstance, pool: Pool) {
    app.get(
        "/api/me/profile",
        {
            onRequest: [authenticate, requirePasswordChanged],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub);
            const profile = await getMyProfile(pool, userId);

            return reply.code(200).send(profile);
        },
    );
}

export function registerUserRoutes(app: FastifyInstance, pool: Pool) {
    importUser(app, pool);
    getUsersRoute(app, pool);
    getMyProfileRoute(app, pool);
}
