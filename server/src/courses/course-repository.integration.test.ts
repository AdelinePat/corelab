import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import type { NewCourse, Course } from './course-types';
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
import { saveNewCourse, findCourseById } from './course-repository';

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

export function buildNewCourse(): NewCourse {
    return {
        title: 'Some random course',
        description: "trust me you'll learn something",
    };
}

describe('saveNewCourse', () => {
    it('should insert the course when the new course is valid', async () => {
        // Arrange
        const newCourse = buildNewCourse();

        // Act
        const id = await saveNewCourse(connection, newCourse);

        const [rows] = await connection.execute<RowDataPacket[]>(
            'SELECT id, title, description FROM courses WHERE id = ?',
            [id],
        );

        const result = {
            id: rows[0].id,
            title: rows[0].title,
            description: rows[0].description,
        };

        // Assert
        expect(result).toEqual({
            id,
            title: newCourse.title,
            description: newCourse.description,
        });
    });
});

describe('findCourseById', () => {
    it('should return the course when it exists', async () => {
        // Arrange
        const newCourse = buildNewCourse();
        const id = await saveNewCourse(connection, newCourse);

        // Act
        const course = await findCourseById(connection, id);

        // Assert
        expect(course).not.toBeNull();
        expect(course).toEqual({
            id,
            title: newCourse.title,
            description: newCourse.description,
        });
    });

    it('should return null when the course id is unknown', async () => {
        // Act
        const course = await findCourseById(pool, 0);

        // Assert
        expect(course).toBeNull();
    });
});
