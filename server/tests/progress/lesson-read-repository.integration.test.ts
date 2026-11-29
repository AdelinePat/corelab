import type { Pool, PoolConnection } from "mysql2/promise";
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll,
    beforeEach,
    afterEach,
} from "vitest";
import { randomUUID } from "crypto";
import { createMysqlPool } from "../../src/databases/mysql-connection";
import { readMysqlConfig } from "../../src/databases/mysql-config";
import { createUser } from "../../src/users/user-repository";
import { Role } from "../../src/users/user-types";
import { saveNewCourse } from "../../src/courses/course-repository";
import { saveNewLesson } from "../../src/lessons/lesson-repository";
import {
    findLessonReadAt,
    markLessonAsReadInDb,
} from "../../src/progress/lesson-read-repository";

let pool: Pool;
let connection: PoolConnection;

beforeAll(() => {
    const result = readMysqlConfig(process.env);
    if (!result.ok) {
        throw new Error(
            `Cannot run integration tests: ${result.missing.join(", ")}`,
        );
    }
    pool = createMysqlPool(result.config);
});

afterAll(async () => {
    await pool.end();
});

beforeEach(async () => {
    connection = await pool.getConnection();
    await connection.beginTransaction();
});

afterEach(async () => {
    await connection.rollback(); // undo everything the test did
    connection.release();
});

async function createStudent() {
    return await createUser(connection, {
        lastname: "Lovelace",
        firstname: "Ada",
        email: `${randomUUID()}@test.local`,
        role: Role.Student,
        passwordHash: "not-a-real-hash",
    });
}

async function createLesson() {
    const courseId = await saveNewCourse(connection, {
        title: `course ${randomUUID()}`,
        description: null,
    });
    return await saveNewLesson(connection, {
        courseId,
        title: `lesson ${randomUUID()}`,
        position: 1,
    });
}

describe("markLessonAsReadInDb and findLessonReadAt", () => {
    it("should give null for a lesson never marked as read", async () => {
        // Arrange
        const userId = await createStudent();
        const lessonId = await createLesson();

        // Act & Assert
        expect(await findLessonReadAt(connection, userId, lessonId)).toBeNull();
    });

    it("should save the read with a date", async () => {
        // Arrange
        const userId = await createStudent();
        const lessonId = await createLesson();

        // Act
        await markLessonAsReadInDb(connection, userId, lessonId);

        // Assert
        expect(await findLessonReadAt(connection, userId, lessonId)).toBeInstanceOf(Date);
    });

    it("should keep the first date when the lesson is marked again", async () => {
        // Arrange: a first read in the past
        const userId = await createStudent();
        const lessonId = await createLesson();
        const firstRead = new Date("2030-01-05T10:00:00Z");
        await connection.execute(
            "INSERT INTO lesson_reads (user_id, lesson_id, read_at) VALUES (?, ?, ?)",
            [userId, lessonId, firstRead],
        );

        // Act: no error on the second mark
        await markLessonAsReadInDb(connection, userId, lessonId);

        // Assert
        expect(await findLessonReadAt(connection, userId, lessonId)).toEqual(firstRead);
    });

    it("should keep the reads of each student separate", async () => {
        // Arrange
        const me = await createStudent();
        const other = await createStudent();
        const lessonId = await createLesson();

        // Act
        await markLessonAsReadInDb(connection, other, lessonId);

        // Assert
        expect(await findLessonReadAt(connection, me, lessonId)).toBeNull();
    });
});
