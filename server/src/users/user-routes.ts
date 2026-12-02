import type { Pool } from "mysql2/promise";
import { type FastifyInstance } from "fastify";
import { importUsersFromCsv, listUsers, getMyProfile } from "./user-service";
import { resendPasswordLink } from "../auth/password-link-service";
import type { MailContext } from "../mail/mailer";
import { ErrorCode } from "../errors/error-code";
import RamError from "../errors/ram-error";
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from "../auth/auth-middleware";
import { Role } from "./user-types";
import { UserSchema } from "./user-types";
import { toFastifyJsonSchema } from "../api-documentation/route-schemas";
import {
    type ImportUsersRequest,
    type ListUsersQuery,
    importUsersSchema,
    listUsersSchema,
    getMyProfileSchema,
    resendInviteSchema,
} from "./user-schemas";

function importUser(app: FastifyInstance, pool: Pool, mail: MailContext) {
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

            const result = await importUsersFromCsv(pool, csv, mail);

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
            const { role, withoutClass } = request.query;
            const users = await listUsers(pool, role, withoutClass === "true");
            return reply.code(200).send(users);
        },
    );
}

function getMyProfileRoute(app: FastifyInstance, pool: Pool) {
    app.get(
        "/api/me/profile",
        {
            schema: getMyProfileSchema,
            onRequest: [authenticate, requirePasswordChanged],
        },
        async (request, reply) => {
            const userId = Number(request.user.sub);
            const profile = await getMyProfile(pool, userId);

            return reply.code(200).send(profile);
        },
    );
}

// POST /api/users/:userId/resend-invite: a new password link (the old ones stop working)
function resendInviteRoute(app: FastifyInstance, pool: Pool, mail: MailContext) {
    app.post<{ Params: { userId: number } }>(
        "/api/users/:userId/resend-invite",
        {
            schema: resendInviteSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const purpose = await resendPasswordLink(pool, mail, request.params.userId);
            return reply.code(200).send({ purpose });
        },
    );
}

export function registerUserRoutes(app: FastifyInstance, pool: Pool, mail: MailContext) {
    app.addSchema({ ...toFastifyJsonSchema(UserSchema), $id: "User" });

    importUser(app, pool, mail);
    resendInviteRoute(app, pool, mail);
    getUsersRoute(app, pool);
    getMyProfileRoute(app, pool);
}
