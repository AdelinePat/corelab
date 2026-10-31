import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll,
    beforeEach,
    afterEach,
} from 'vitest';
import { createMysqlPool } from '../databases/mysql-connection';
import { readMysqlConfig } from '../databases/mysql-config';
import { addMembersToClass } from './class-member-repository';
import { ClassNotFoundError } from './class-error';
import { saveNewClass } from './class-repository';
import { createUser } from '../users/user-repository';
import { Role } from '../users/user-types';
import { UsersDoesNotExistError } from '../users/user-error';
import { randomUUID } from 'crypto';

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

const INEXISTANT_ID = 999_999_999;

function buildNewUser() {
    return {
        lastname: 'Doe',
        firstname: 'John',
        email: `john.doe${randomUUID()}@example.com`,
        role: Role.Student,
        passwordHash: 'hashedpassword',
    };
}

describe('addMembersToClass', () => {
    it('should add members to a class', async () => {
        // Arrange
        const classId = await saveNewClass(connection, { name: 'Some random class' });
        const userId1 = await createUser(connection, buildNewUser());
        const userId2 = await createUser(connection, buildNewUser());
        const userId3 = await createUser(connection, buildNewUser());

        const userIds = new Set([userId1, userId2, userId3]);

        // Act
        await addMembersToClass(connection, classId, userIds);


        const [rows] = await connection.execute<RowDataPacket[]>(
            'SELECT class_id, user_id FROM class_members WHERE class_id = ?',
            [classId],
        );

        // Assert
        expect(rows).toHaveLength(3);
        expect(rows[0].user_id).toBe(userId1);
        expect(rows[1].user_id).toBe(userId2);
        expect(rows[2].user_id).toBe(userId3);
    });

    it('should throw UsersDoesNotExistError when adding non existant member to a class', async () => {
        // Arrange
        const classId = await saveNewClass(connection, { name: 'Some random class' });

        // Act & Assert
        await expect(addMembersToClass(connection, classId, new Set([INEXISTANT_ID]))).rejects.toBeInstanceOf(UsersDoesNotExistError);
    });

     it('should throw ClassNotFoundError when adding members to a non-existent class', async () => {
        // Arrange
        const userId1 = await createUser(connection, buildNewUser());
        const userId2 = await createUser(connection, buildNewUser());
        const userId3 = await createUser(connection, buildNewUser());

        const userIds = new Set([userId1, userId2, userId3]);

        // Act & Assert
        await expect(addMembersToClass(connection, INEXISTANT_ID, userIds)).rejects.toBeInstanceOf(ClassNotFoundError);
    });


    it('should not duplicate members in a class', async () => {
        // Arrange
        const classId = await saveNewClass(connection, { name: 'Some random class' });
        const userId1 = await createUser(connection, buildNewUser());
        const userId2 = await createUser(connection, buildNewUser());
        const userId3 = await createUser(connection, buildNewUser());

        // Act
        await addMembersToClass(connection, classId, new Set([userId1, userId2]));
        await addMembersToClass(connection, classId, new Set([userId1, userId2, userId3]));

        const [rows] = await connection.execute<RowDataPacket[]>(
            'SELECT class_id, user_id FROM class_members WHERE class_id = ?',
            [classId],
        );

        // Assert
        expect(rows).toHaveLength(3);
        expect(rows[0].user_id).toBe(userId1);
        expect(rows[1].user_id).toBe(userId2);
        expect(rows[2].user_id).toBe(userId3);
    });
});
