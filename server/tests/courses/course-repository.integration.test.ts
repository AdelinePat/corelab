import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import type { NewCourse, Course } from "../../src/courses/course-types";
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
import {
    saveNewCourse,
    findCourseById,
    findAllActiveCourses,
    findActiveCoursesByIds,
    findAllCoursesByIds,
} from "../../src/courses/course-repository";
import { loadSeedIds, withoutSeed } from "../helpers/seed";
import { AlreadyExistsCourseError } from "../../src/courses/course-error";
import { buildNewCourse } from "../helpers/course-fixtures";

let seedIds: Set<number>;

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
    await pool.end(); // otherwise vitest hangs on open connections
});

beforeEach(async () => {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    seedIds = await loadSeedIds(connection, "courses");
});

afterEach(async () => {
    await connection.rollback(); // undo everything the test did
    connection.release(); // give the connection back to the pool
});


describe("saveNewCourse", () => {
    it("should insert the course when the new course is valid", async () => {
        // Arrange
        const newCourse = buildNewCourse();

        // Act
        const id = await saveNewCourse(connection, newCourse);

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT id, title, description FROM courses WHERE id = ?",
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

    it("should insert a course with a null description", async () => {
        const id = await saveNewCourse(connection, {
            ...buildNewCourse(),
            description: null,
        });

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT description FROM courses WHERE id = ?",
            [id],
        );
        expect(rows[0].description).toBeNull();
    });

    it("should throw AlreadyExistsCourseError when an active course has the same title", async () => {
        const newCourse = buildNewCourse();
        await saveNewCourse(connection, newCourse);

        await expect(saveNewCourse(connection, newCourse)).rejects.toThrow(
            AlreadyExistsCourseError,
        );
    });

    it("should throw AlreadyExistsCourseError when an archived course has the same title", async () => {
        const newCourse = buildNewCourse();
        const id = await saveNewCourse(connection, newCourse);
        await connection.execute(
            "UPDATE courses SET deleted_at = UTC_TIMESTAMP() WHERE id = ?",
            [id],
        );

        await expect(saveNewCourse(connection, newCourse)).rejects.toThrow(
            AlreadyExistsCourseError,
        );
    });

    it("should keep the original driver error as the cause", async () => {
        const newCourse = buildNewCourse();
        await saveNewCourse(connection, newCourse);

        const error = await saveNewCourse(connection, newCourse).catch(
            (e) => e,
        );

        expect((error.cause as { code?: string }).code).toBe("ER_DUP_ENTRY");
    });
});


describe("findCourseById", () => {
    it("should return the course when it exists", async () => {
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

    it("should return nothing when the course is soft deleted", async () => {
        // Arrange
        const newCourse = buildNewCourse();
        const id = await saveNewCourse(connection, newCourse);
        const [rows] = await connection.execute<RowDataPacket[]>(
            "UPDATE courses SET deleted_at = NOW() WHERE id = ?",
            [id],
        );
        // Act
        const course = await findCourseById(connection, id);

        // Assert
        expect(course).toBeNull();
    });

    it("should return null when the course id is unknown", async () => {
        // Act
        const course = await findCourseById(pool, 0);

        // Assert
        expect(course).toBeNull();
    });
});

describe("findAllActiveCourses", () => {
    it("should return the courses when they exist", async () => {
        // Arrange
        const newCourse = buildNewCourse();
        const newCourse2 = buildNewCourse();
        newCourse2.title = "Another course";
        const id = await saveNewCourse(connection, newCourse);
        const id2 = await saveNewCourse(connection, newCourse2);
        // Act
        const courses = withoutSeed(
            await findAllActiveCourses(connection),
            seedIds,
        );

        // Assert
        expect(courses).toEqual([
            {
                id,
                title: newCourse.title,
                description: newCourse.description,
            },
            {
                id: id2,
                title: newCourse2.title,
                description: newCourse.description,
            },
        ]);
    });

    it("should return empty array when no active courses exist", async () => {
        // Act
        const courses = withoutSeed(
            await findAllActiveCourses(connection),
            seedIds,
        );

        // Assert
        expect(courses).toEqual([]);
    });
});

describe("findActiveCoursesByIds", () => {
    it("should return the courses when they exist", async () => {
        // Arrange
        const newCourse = buildNewCourse();
        const newCourse2 = buildNewCourse();
        newCourse2.title = "Another course2";
        const id = await saveNewCourse(connection, newCourse);
        const id2 = await saveNewCourse(connection, newCourse2);

        // Act
        const courses = await findActiveCoursesByIds(
            connection,
            new Set([id, id2]),
        );

        // Assert
        expect(courses).toEqual([
            {
                id,
                title: newCourse.title,
                description: newCourse.description,
            },
            {
                id: id2,
                title: newCourse2.title,
                description: newCourse.description,
            },
        ]);
    });

    it("should return empty array when empty set is passed", async () => {
        // Act
        const courses = await findActiveCoursesByIds(pool, new Set());

        // Assert
        expect(courses).toEqual([]);
    });
});

describe("findAllCoursesByIds", () => {
    it("should return the courses when they exist", async () => {
        // Arrange
        const newCourse = buildNewCourse();
        const newCourse2 = buildNewCourse();
        newCourse2.title = "Another course2";
        const id = await saveNewCourse(connection, newCourse);
        const id2 = await saveNewCourse(connection, newCourse2);
        await connection.execute<RowDataPacket[]>(
            "UPDATE courses SET deleted_at = NOW() WHERE id = ?",
            [id],
        );

        // Act
        const courses = withoutSeed(
            await findAllCoursesByIds(connection, new Set([id, id2])),
            seedIds,
        );

        // Assert
        expect(courses).toEqual([
            {
                id,
                title: newCourse.title,
                description: newCourse.description,
                isActive: false,
            },
            {
                id: id2,
                title: newCourse2.title,
                description: newCourse.description,
                isActive: true,
            },
        ]);
    });

    it("should return empty array when empty set is passed", async () => {
        // Act
        const courses = withoutSeed(
            await findAllCoursesByIds(connection, new Set()),
            seedIds,
        );

        // Assert
        expect(courses).toEqual([]);
    });
});
