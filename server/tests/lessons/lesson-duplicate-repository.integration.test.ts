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
import { createMysqlPool } from "../../src/databases/mysql-connection";
import { readMysqlConfig } from "../../src/databases/mysql-config";
import { saveNewCourse } from "../../src/courses/course-repository";
import {
    findLessonTitlesInCourse,
    findNextLessonPosition,
    saveNewLesson,
    softDeleteLessonInDb,
} from "../../src/lessons/lesson-repository";
import { buildNewCourse } from "../helpers/course-fixtures";

let pool: Pool;
let connection: PoolConnection;

beforeAll(() => {
    const result = readMysqlConfig(process.env);
    if (!result.ok) {
        throw new Error(`Cannot run integration tests: ${result.missing.join(", ")}`);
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

describe("findLessonTitlesInCourse", () => {
    it("should return the titles of the course, archived lessons included", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const otherCourseId = await saveNewCourse(connection, buildNewCourse());
        await saveNewLesson(connection, { courseId, title: "Intro", position: 1 });
        const archivedId = await saveNewLesson(connection, { courseId, title: "Old", position: 2 });
        await softDeleteLessonInDb(connection, archivedId);
        await saveNewLesson(connection, { courseId: otherCourseId, title: "Elsewhere", position: 1 });

        // Act
        const titles = await findLessonTitlesInCourse(connection, courseId);

        // Assert
        expect([...titles].sort()).toEqual(["Intro", "Old"]);
    });

    it("should return an empty list for a course without lessons", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, buildNewCourse());

        // Act & Assert
        expect(await findLessonTitlesInCourse(connection, courseId)).toEqual([]);
    });
});

describe("findNextLessonPosition", () => {
    it("should return 1 for a course without lessons", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, buildNewCourse());

        // Act & Assert
        expect(await findNextLessonPosition(connection, courseId)).toBe(1);
    });

    it("should return the position after the last active lesson, ignoring archived ones", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, buildNewCourse());
        await saveNewLesson(connection, { courseId, title: "A", position: 1 });
        await saveNewLesson(connection, { courseId, title: "B", position: 3 });
        const archivedId = await saveNewLesson(connection, { courseId, title: "C", position: 9 });
        await softDeleteLessonInDb(connection, archivedId);

        // Act & Assert
        expect(await findNextLessonPosition(connection, courseId)).toBe(4);
    });
});
