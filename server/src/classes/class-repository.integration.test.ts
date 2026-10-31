import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import type { NewClassRoom } from './class-types';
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
import { saveNewClass } from './class-repository';
import { ClassAlreadyExistsError } from './class-error';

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

function buildNewClass(): NewClassRoom {
    return {
        name: 'Some random class',
    };
}

describe('saveNewClass', () => {
    it('should insert the class when the new class name is valid', async () => {
        // Arrange
        const newClass = buildNewClass();

        // Act
        const id = await saveNewClass(connection, newClass);

        const [rows] = await connection.execute<RowDataPacket[]>(
            'SELECT id, name FROM classes WHERE id = ?',
            [id],
        );

        const result = {
            id: rows[0].id,
            name: rows[0].name,
        };

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].name).toBe(newClass.name);
    });

    it('should throw ClassAlreadyExistsError when a class with the same name already exists', async () => {
        // Arrange
        const newClass = buildNewClass();
        await saveNewClass(connection, newClass); // first insertion

        // Act & assert
        await expect(saveNewClass(connection, newClass)).rejects.toBeInstanceOf(
            ClassAlreadyExistsError,
        );
    });

    it('should throw ClassAlreadyExistsError when a class with the same name with different case', async () => {
        // Arrange
        await saveNewClass(connection, { name: 'A class Name' }); // first insertion

        // Act & assert
        await expect(
            saveNewClass(connection, { name: 'a class NAME' }),
        ).rejects.toBeInstanceOf(ClassAlreadyExistsError);
    });
});
