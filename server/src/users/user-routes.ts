import type { Pool } from 'mysql2/promise';
import { type FastifyInstance } from 'fastify';
import { importUsersFromCsv } from './user-service';
import { ErrorCode } from '../errors/error-code';
import RamError from '../errors/ram-error';
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from '../auth/auth-middleware';
import { Role } from './user-types';

function addCsvParser(app: FastifyInstance) {
    app.addContentTypeParser(
        'text/csv',
        { parseAs: 'string', bodyLimit: 1_000_000 }, // size limit, ~1 MB
        (req, body, done) => done(null, body), // body is already a UTF-8 string
    );
}

function importUser(app: FastifyInstance, pool: Pool) {
    // This route is currently open: do not deploy it as is.
    app.post(
        '/api/users/import',
        {
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            if (typeof request.body !== 'string') {
                throw new RamError(
                    ErrorCode.UnsupportedMediaType,
                    'The request body must be a CSV file (Content-Type: text/csv)',
                );
            }

            const result = await importUsersFromCsv(
                pool,
                request.body as string,
            );
            return reply.code(201).send(result);
        },
    );
}

export function registerUserRoutes(app: FastifyInstance, pool: Pool) {
    addCsvParser(app);
    importUser(app, pool);
}
