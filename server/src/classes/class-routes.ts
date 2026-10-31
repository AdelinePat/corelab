import type { Pool } from 'mysql2/promise';
import { type FastifyInstance } from 'fastify';
import { createClass } from './class-service';
import {
    authenticate,
    requireRole,
    requirePasswordChanged,
} from '../auth/auth-middleware';
import { Role } from '../users/user-types';

const createClassSchema = {
    body: {
        type: 'object',
        required: ['name'],
        properties: {
            name: { type: 'string', minLength: 1 },
        },
    },
};

function createClassRoute(app: FastifyInstance, pool: Pool) {
    app.post<{ Body: { name: string } }>(
        '/api/classes',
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

export function registerClassRoutes(app: FastifyInstance, pool: Pool) {
    createClassRoute(app, pool);
}
