import type { Pool } from 'mysql2/promise';
import { type FastifyInstance } from 'fastify';
import { importExamFromCsv } from './exam-service';
import { importExamSchema } from './exam-schemas';
import { ErrorCode } from '../errors/error-code';
import RamError from '../errors/ram-error';
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from '../auth/auth-middleware';
import { Role } from '../users/user-types';

type ImportExamRequest = {
    title: string;
    passThreshold: number;
    file: Buffer;
};

function importExamRoute(app: FastifyInstance, pool: Pool) {
    app.post<{ Params: { lessonId: number }; Body: ImportExamRequest }>(
        '/api/lessons/:lessonId/exam/import',
        {
            schema: importExamSchema,
            onRequest: [
                authenticate,
                requirePasswordChanged,
                requireRole(Role.Admin),
            ],
        },
        async (request, reply) => {
            const { title, passThreshold, file } = request.body;

            // A plain text field named "file" would arrive as a string, not a Buffer
            if (!Buffer.isBuffer(file)) {
                throw new RamError(
                    ErrorCode.UnsupportedMediaType,
                    'The "file" field must be an uploaded CSV file',
                );
            }

            const csv = new TextDecoder().decode(file); // bytes to text
            const created = await importExamFromCsv(
                pool,
                { lessonId: request.params.lessonId, title, passThreshold },
                csv,
            );
            return reply.code(201).send(created);
        },
    );
}

export function registerExamRoutes(app: FastifyInstance, pool: Pool) {
    importExamRoute(app, pool);
}