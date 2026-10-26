import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { type NewUserRecord, Role } from './user-types';

import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll,
    beforeEach,
    afterEach,
} from 'vitest';
import { randomUUID } from 'node:crypto';
import { createMysqlPool } from '../databases/mysql-connection';
import { readMysqlConfig } from '../databases/mysql-config';
import { createUser } from './user-repository';
import { ErrorCode } from '../errors/error-code';

describe('createUser', () => {
    let pool: Pool;
    let connection: PoolConnection;

    beforeAll(() => {
        const result = readMysqlConfig(process.env);
        if (!result.ok) {
            throw new Error(
                `Cannot run integration tests: ${result.missing.join(', ')}`,
            );
        }
        pool = createMysqlPool(result.config);
    });

    afterAll(async () => {
        await pool.end(); // otherwise vitest hangs on open connections
    });

    beforeEach(async () => {
        connection = await pool.getConnection();
        await connection.beginTransaction();
    });

    afterEach(async () => {
        await connection.rollback(); // undo everything the test did
        connection.release(); // give the connection back to the pool
    });

    function buildRecord(): NewUserRecord {
        return {
            lastname: 'Doe',
            firstname: 'Jane',
            email: `test-${randomUUID()}@example.com`,
            role: Role.Student,
            passwordHash: 'fake-hash',
        };
    }

    it('should insert the user when the record is valid', async () => {
        const record = buildRecord();

        const id = await createUser(connection, record);

        // read it back with the SAME connection, so the uncommitted row is visible
        const [rows] = await connection.execute<RowDataPacket[]>(
            'SELECT lastname, firstname, email, `role`, password_hash FROM users WHERE id = ?',
            [id],
        );
        expect(rows).toEqual([
            {
                lastname: 'Doe',
                firstname: 'Jane',
                email: record.email,
                role: 'student',
                password_hash: 'fake-hash',
            },
        ]);
    });

    it('should reject the insert when the email already exists', async () => {
        const record = buildRecord();

        await createUser(connection, record);
        await expect(createUser(connection, record)).rejects.toMatchObject({
            code: ErrorCode.Conflict,
            details: { email: record.email },
        });
    });
});
