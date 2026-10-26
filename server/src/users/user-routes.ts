import type { Pool } from 'mysql2/promise';
import { type FastifyInstance } from 'fastify';
import { importUsersFromCsv } from './user-service';

export function registerUserRoutes(app: FastifyInstance, pool: Pool) {
    app.addContentTypeParser(
        'text/csv',
        { parseAs: 'string', bodyLimit: 1_000_000 }, // size limit, ~1 MB
        (req, body, done) => done(null, body), // body is already a UTF-8 string
    );

    // TODO(auth): restrict to admins once the auth module exists.
    // This route is currently open: do not deploy it as is.
    app.post('/api/users/import', async (request, reply) => {
        const result = await importUsersFromCsv(pool, request.body as string);
        return reply.code(201).send(result);
    });
}
