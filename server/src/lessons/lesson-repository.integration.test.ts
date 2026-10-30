import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import type { NewLesson, Lesson } from './lesson-types';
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
import {
    saveNewLesson,
    findLessonById,
    hardDeleteLesson,
} from './lesson-repository';
import { saveNewCourse } from '../courses/course-repository';
import { CourseNotFoundError } from '../courses/course-error';
import type { NewCourse } from '../courses/course-types';

let pool: Pool;
let connection: PoolConnection;
const newCourse = buildNewCourse();

export function buildNewCourse(): NewCourse {
    return {
        title: 'Some random course',
        description: "trust me you'll learn something",
    };
}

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

function buildNewLesson(courseId: number): NewLesson {
    return {
        courseId: courseId,
        title: 'Definitely learn something',
        position: 1,
    };
}

describe('saveNewLesson', () => {
    it('should insert the lesson when the new lesson is valid', async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const newLesson = buildNewLesson(courseId);

        // Act
        const id = await saveNewLesson(connection, newLesson);

        const [rows] = await connection.execute<RowDataPacket[]>(
            'SELECT id, course_id, title, `position` FROM lessons WHERE id = ?',
            [id],
        );

        const result = {
            id: rows[0].id,
            courseId: rows[0].course_id,
            title: rows[0].title,
            position: rows[0].position,
        };

        // Assert
        expect(result).toEqual({
            id,
            courseId: newLesson.courseId,
            title: newLesson.title,
            position: newLesson.position,
        });
    });

    it('should throw CourseNotFoundError when the course id is unknown', async () => {
        // Arrange
        const newLesson = buildNewLesson(0);

        // Act & Assert
        await expect(
            saveNewLesson(connection, newLesson),
        ).rejects.toBeInstanceOf(CourseNotFoundError);

        const [rows] = await connection.execute<RowDataPacket[]>(
            'SELECT id FROM lessons WHERE course_id = ?',
            [newLesson.courseId],
        );

        expect(rows).toHaveLength(0);
    });
});

describe('findLessonById', () => {
    it('should return the lesson when it exists', async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const newLesson = buildNewLesson(courseId);
        const id = await saveNewLesson(connection, newLesson);

        // Act
        const lesson = await findLessonById(connection, id);

        // Assert
        expect(lesson).not.toBeNull();
        expect(lesson).toEqual({
            id,
            courseId: newLesson.courseId,
            title: newLesson.title,
            position: newLesson.position,
        });
    });

    it('should return null when the lesson id is unknown', async () => {
        // Act
        const lesson = await findLessonById(pool, 0);

        // Assert
        expect(lesson).toBeNull();
    });
});

describe('hardDeleteLesson', () => {
    it('should delete the row when the lesson exists', async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const id = await saveNewLesson(connection, buildNewLesson(courseId));

        // Act
        const wasDeleted = await hardDeleteLesson(connection, id);

        // raw read: the row must be gone, not just hidden
        const [rows] = await connection.execute<RowDataPacket[]>(
            'SELECT id FROM lessons WHERE id = ?',
            [id],
        );

        // Assert
        expect(wasDeleted).toBe(true);
        expect(rows).toHaveLength(0);
    });

    it('should return false when the lesson id is unknown', async () => {
        // Arrange
        const id = 0;

        // Act
        const wasDeleted = await hardDeleteLesson(connection, id);

        // Assert
        expect(wasDeleted).toBe(false);
    });

    it('should delete a lesson that was soft-deleted', async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const id = await saveNewLesson(connection, buildNewLesson(courseId));
        // Manually soft delete the lesson
        await connection.execute<RowDataPacket[]>(
            'UPDATE lessons SET deleted_at = NOW() ' +
                'WHERE id = ? AND deleted_at IS NULL;',
            [id],
        );

        // Act
        const wasDeleted = await hardDeleteLesson(connection, id);

        // raw read: the row must be gone, not just hidden
        const [rows] = await connection.execute<RowDataPacket[]>(
            'SELECT id FROM lessons WHERE id = ?',
            [id],
        );

        // Assert
        expect(wasDeleted).toBe(true);
        expect(rows).toHaveLength(0);
    });
});
