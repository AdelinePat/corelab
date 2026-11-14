import type { Pool } from 'mysql2/promise';
import { type FastifyInstance } from 'fastify';
import { importExamFromCsv } from './exam-service';
import { importExamSchema } from './exam-schemas';
import type { ExamSettings } from './exam-types';
import { ErrorCode } from '../errors/error-code';
import RamError from '../errors/ram-error';
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from '../auth/auth-middleware';
import { Role } from '../users/user-types';

// the user routes already teach Fastify to read text/csv: only add it if it is missing
function addCsvParser(app: FastifyInstance) {
    if (app.hasContentTypeParser('text/csv')) return;

    app.addContentTypeParser(
        'text/csv',
        { parseAs: 'string', bodyLimit: 1_000_000 }, // size limit, ~1 MB
        (req, body, done) => done(null, body), // body is already a UTF-8 string
    );
}

function importExamRoute(app: FastifyInstance, pool: Pool) {
    app.post<{ Querystring: ExamSettings }>(
        '/api/exams/import',
        {
            schema: importExamSchema,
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

            const { lessonId, title, passThreshold } = request.query;
            const created = await importExamFromCsv(
                pool,
                { lessonId, title, passThreshold },
                request.body,
            );
            return reply.code(201).send(created);
        },
    );
}

export function registerExamRoutes(app: FastifyInstance, pool: Pool) {
    addCsvParser(app);
    importExamRoute(app, pool);
}
