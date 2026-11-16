import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import { importUsersFromCsv } from "./user-service";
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

export function registerUserRoutes(app: FastifyInstance, pool: Pool) {
    importUser(app, pool);
}
