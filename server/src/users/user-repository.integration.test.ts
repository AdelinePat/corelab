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
import {
    createUser,
    createUsers,
    findUserById,
    findUserForLoginByEmail,
    findUserForLoginById,
    updatePassword,
} from './user-repository';
import { ErrorCode } from '../errors/error-code';
import { UserAlreadyExistsError } from './user-error';

let pool: Pool;
let connection: PoolConnection;
const createdEmails: string[] = [];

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

    if (createdEmails.length > 0) {
        await pool.query('DELETE FROM users WHERE email IN (?)', [
            createdEmails,
        ]);
        createdEmails.length = 0;
    }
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

describe('createUser', () => {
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
        UserAlreadyExistsError;
        await expect(createUser(connection, record)).rejects.toBeInstanceOf(
            UserAlreadyExistsError,
        );
    });
});

describe('createUsers', () => {
    it('should insert all users and return their ids when the records are valid', async () => {
        const records = [buildRecord(), buildRecord()];
        createdEmails.push(...records.map((r) => r.email));

        const result = await createUsers(pool, records);

        const [rows] = await pool.query<RowDataPacket[]>(
            'SELECT id, email FROM users WHERE email IN (?) ORDER BY id',
            [records.map((r) => r.email)],
        );

        expect(rows).toEqual(result);
    });

    it('should save none of the users when one email already exists', async () => {
        const existing = buildRecord();
        const fresh = buildRecord();
        createdEmails.push(existing.email, fresh.email); // cleanup, even if the test fails

        await createUsers(pool, [existing]);

        await expect(
            createUsers(pool, [fresh, existing]),
        ).rejects.toMatchObject({
            code: ErrorCode.Conflict,
            details: { email: existing.email },
        });

        const [rows] = await pool.query<RowDataPacket[]>(
            'SELECT email FROM users WHERE email = ?',
            [fresh.email],
        );
        expect(rows).toHaveLength(0);
    });
});

describe('findUserForLoginByEmail', () => {
    it('should return the user with its hash when the email exists', async () => {
        // Arrange
        const record = buildRecord();
        const id = await createUser(connection, record);

        // Act
        const user = await findUserForLoginByEmail(connection, record.email);

        // Assert
        expect(user).not.toBeNull();
        expect(user).toEqual({
            id,
            lastname: record.lastname,
            firstname: record.firstname,
            email: record.email,
            role: record.role,
            passwordHash: record.passwordHash,
            passwordChangedAt: null,
        });
    });

    it('should return null when the email is unknown', async () => {
        // Arrange
        const record = buildRecord();

        // Act
        const user = await findUserForLoginByEmail(pool, record.email);

        // Assert
        expect(user).toBeNull();
    });
});

describe('findUserById', () => {
    it('should return the user without its hash when the id exists', async () => {
        // Arrange
        const record = buildRecord();
        const id = await createUser(connection, record);

        // Act
        const user = await findUserById(connection, id);

        // Assert
        expect(user).not.toBeNull();
        expect(user).toEqual({
            id,
            lastname: record.lastname,
            firstname: record.firstname,
            email: record.email,
            role: record.role,
            passwordChangedAt: null,
        });
    });

    it('should return null when the id is unknown', async () => {
        // Act
        const user = await findUserById(pool, 0);

        // Assert
        expect(user).toBeNull();
    });
});

describe('findUserForLoginById', () => {
    it('should return the user with its hash when the id exists', async () => {
        // Arrange
        const record = buildRecord();
        const id = await createUser(connection, record);

        // Act
        const user = await findUserForLoginById(connection, id);

        // Assert
        expect(user).not.toBeNull();
        expect(user).toEqual({
            id,
            lastname: record.lastname,
            firstname: record.firstname,
            email: record.email,
            role: record.role,
            passwordHash: record.passwordHash,
            passwordChangedAt: null,
        });
    });

    it('should return null when the id is unknown', async () => {
        // Act
        const user = await findUserForLoginById(pool, 0);

        // Assert
        expect(user).toBeNull();
    });
});

describe('updatePassword', () => {
    it('should return the user with its hash when the id exists', async () => {
        // Arrange
        const newPassword = 'new-password';
        const record = buildRecord();
        const id = await createUser(connection, record);

        // Act
        const updated = await updatePassword(connection, id, newPassword); // delibarately not hashed for assertion
        const user = await findUserForLoginById(connection, id);

        // Assert
        expect(updated).toBe(true);
        expect(user).not.toBeNull();
        expect(user).toEqual({
            id,
            lastname: record.lastname,
            firstname: record.firstname,
            email: record.email,
            role: record.role,
            passwordHash: 'new-password',
            passwordChangedAt: expect.any(Date),
        });
    });
});
