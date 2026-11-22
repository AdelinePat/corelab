import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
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
import { ClassNotFoundError } from "../../src/classes/class-error";
import { saveNewClass } from "../../src/classes/class-repository";
import type { NewCourse } from "../../src/courses/course-types";
import type { NewClassRoom } from "../../src/classes/class-types";
import type { NewLesson } from "../../src/lessons/lesson-types";
import { saveNewCourse } from "../../src/courses/course-repository";
import {
    assignCoursesToClassInDb,
    findCoursesByClassId,
    findAllCourseWithLessonsByCourseIdAndClassId,
    removeCoursesFromClassInDb,
    isCourseAssignedToClass,
    upsertLessonRelease,
    deleteLessonRelease,
} from "../../src/courses/class-course-repository";
import { CoursesNotFoundError } from "../../src/courses/course-error";
import { randomUUID } from "crypto";
import { saveNewLesson } from "../../src/lessons/lesson-repository";

let pool: Pool;
let connection: PoolConnection;
let positionCounter = 1;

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
});

afterEach(async () => {
    await connection.rollback(); // undo everything the test did
    connection.release(); // give the connection back to the pool
});

const INEXISTANT_ID = 999_999_999;

function buildNewCourse(): NewCourse {
    return {
        title: "Any course title",
        description: "Whatever course description",
    };
}

function buildNewClass(): NewClassRoom {
    return {
        name: "Any class name",
    };
}

function buildNewLesson(courseId: number): NewLesson {
    return {
        courseId: courseId,
        title: `lesson title:${randomUUID()}`,
        position: positionCounter++,
    };
}

describe("assignCoursesToClassInDb", () => {
    it("should add courses to a class", async () => {
        // Arrange
        const classroom = buildNewClass();
        const course = buildNewCourse();
        const classId = await saveNewClass(connection, classroom);
        const courseId = await saveNewCourse(connection, course);

        // Act
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, course_id FROM class_courses WHERE class_id = ?",
            [classId],
        );

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].class_id).toBe(classId);
        expect(rows[0].course_id).toBe(courseId);
    });

    it("should throw CoursesNotFoundError when adding non existant course to a class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });

        // Act & Assert
        await expect(
            assignCoursesToClassInDb(
                connection,
                classId,
                new Set([INEXISTANT_ID]),
            ),
        ).rejects.toBeInstanceOf(CoursesNotFoundError);
    });

    it("should throw ClassNotFoundError when adding courses to a non-existent class", async () => {
        // Arrange
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        const courseId2 = await saveNewCourse(connection, buildNewCourse());
        const courseId3 = await saveNewCourse(connection, buildNewCourse());

        const courseIds = new Set([courseId1, courseId2, courseId3]);

        // Act & Assert
        await expect(
            assignCoursesToClassInDb(connection, INEXISTANT_ID, courseIds),
        ).rejects.toBeInstanceOf(ClassNotFoundError);
    });

    it("should not duplicate courses for a class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        const courseId2 = await saveNewCourse(connection, buildNewCourse());
        const courseId3 = await saveNewCourse(connection, buildNewCourse());

        // Act
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId1, courseId2]),
        );
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId1, courseId2, courseId3]),
        );

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, course_id FROM class_courses WHERE class_id = ?",
            [classId],
        );

        // Assert
        expect(rows).toHaveLength(3);
        expect(rows[0].course_id).toBe(courseId1);
        expect(rows[1].course_id).toBe(courseId2);
        expect(rows[2].course_id).toBe(courseId3);
    });
});

describe("removeCoursesFromClassInDb", () => {
    it("should remove the given courses and keep the others from the class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildNewClass());
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        const courseId2 = await saveNewCourse(connection, buildNewCourse());
        const courseId3 = await saveNewCourse(connection, buildNewCourse());
        const courseIds = new Set([courseId1, courseId2, courseId3]);
        await assignCoursesToClassInDb(connection, classId, courseIds);

        // Act
        await removeCoursesFromClassInDb(
            connection,
            classId,
            new Set([courseId1, courseId2]),
        );

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, course_id FROM class_courses WHERE class_id = ?",
            [classId],
        );

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].course_id).toBe(courseId3);
    });

    it("should not remove the courses from other classes", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });
        const classId2 = await saveNewClass(connection, {
            name: "Some random class2",
        });
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        const courseId2 = await saveNewCourse(connection, buildNewCourse());
        const courseId3 = await saveNewCourse(connection, buildNewCourse());
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId2]),
        );
        await assignCoursesToClassInDb(
            connection,
            classId2,
            new Set([courseId3, courseId2]),
        );

        // Act
        await removeCoursesFromClassInDb(
            connection,
            classId,
            new Set([courseId2]),
        );
        const [rowsClass1] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, course_id FROM class_courses WHERE class_id = ?",
            [classId],
        );

        const [rowsClass2] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, course_id FROM class_courses WHERE class_id = ?",
            [classId2],
        );

        // Assert
        expect(rowsClass1).toHaveLength(0);
        expect(rowsClass2).toHaveLength(2);
    });

    it("should do nothing when a course is not assigned to the class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        const courseId2 = await saveNewCourse(connection, buildNewCourse());
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId1]),
        );

        // Act
        await removeCoursesFromClassInDb(
            connection,
            classId,
            new Set([courseId2]),
        );

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, course_id FROM class_courses WHERE class_id = ?",
            [classId],
        );

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].course_id).toBe(courseId1);
    });

    it("should do nothing when the list of course ids is empty", async () => {
        // Arrange
        const classId = await saveNewClass(connection, {
            name: "Some random class",
        });
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId1]),
        );

        // Act
        await removeCoursesFromClassInDb(connection, classId, new Set([]));

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT class_id, course_id FROM class_courses WHERE class_id = ?",
            [classId],
        );

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].course_id).toBe(courseId1);
    });

    describe("release dates of the lessons", () => {
        const releaseDate = new Date("2030-01-15T09:30:00Z");

        it("should remove the release dates of the lessons of the removed course for that class", async () => {
            // Arrange
            const classId = await saveNewClass(connection, buildUniqueClass());
            const courseId = await saveNewCourse(connection, buildNewCourse());
            const lessonId1 = await saveNewLesson(
                connection,
                buildNewLesson(courseId),
            );
            const lessonId2 = await saveNewLesson(
                connection,
                buildNewLesson(courseId),
            );
            await assignCoursesToClassInDb(
                connection,
                classId,
                new Set([courseId]),
            );
            await upsertLessonRelease(
                connection,
                classId,
                lessonId1,
                releaseDate,
            );
            await upsertLessonRelease(
                connection,
                classId,
                lessonId2,
                releaseDate,
            );

            // Act
            await removeCoursesFromClassInDb(
                connection,
                classId,
                new Set([courseId]),
            );

            // Assert
            expect(await findAssignedCourseIds(classId)).toHaveLength(0);
            expect(await findReleaseRows(classId)).toHaveLength(0);
        });

        it("should also remove the release dates of archived lessons", async () => {
            // Arrange
            const classId = await saveNewClass(connection, buildUniqueClass());
            const courseId = await saveNewCourse(connection, buildNewCourse());
            const lessonId = await saveNewLesson(
                connection,
                buildNewLesson(courseId),
            );
            await assignCoursesToClassInDb(
                connection,
                classId,
                new Set([courseId]),
            );
            await upsertLessonRelease(
                connection,
                classId,
                lessonId,
                releaseDate,
            );
            await connection.execute(
                "UPDATE lessons SET deleted_at = NOW() WHERE id = ?",
                [lessonId],
            );

            // Act
            await removeCoursesFromClassInDb(
                connection,
                classId,
                new Set([courseId]),
            );

            // Assert
            expect(await findReleaseRows(classId)).toHaveLength(0);
        });

        it("should keep the release dates of the courses that stay assigned", async () => {
            // Arrange
            const classId = await saveNewClass(connection, buildUniqueClass());
            const removedCourseId = await saveNewCourse(
                connection,
                buildNewCourse(),
            );
            const keptCourseId = await saveNewCourse(
                connection,
                buildNewCourse(),
            );
            const removedLessonId = await saveNewLesson(
                connection,
                buildNewLesson(removedCourseId),
            );
            const keptLessonId = await saveNewLesson(
                connection,
                buildNewLesson(keptCourseId),
            );
            await assignCoursesToClassInDb(
                connection,
                classId,
                new Set([removedCourseId, keptCourseId]),
            );
            await upsertLessonRelease(
                connection,
                classId,
                removedLessonId,
                releaseDate,
            );
            await upsertLessonRelease(
                connection,
                classId,
                keptLessonId,
                releaseDate,
            );

            // Act
            await removeCoursesFromClassInDb(
                connection,
                classId,
                new Set([removedCourseId]),
            );
            const rows = await findReleaseRows(classId);

            // Assert
            expect(await findAssignedCourseIds(classId)).toEqual([
                keptCourseId,
            ]);
            expect(rows).toHaveLength(1);
            expect(rows[0].lesson_id).toBe(keptLessonId);
            expect(rows[0].available_from).toEqual(releaseDate);
        });

        it("should keep the release dates of the same lessons for other classes", async () => {
            // Arrange
            const classId = await saveNewClass(connection, buildUniqueClass());
            const otherClassId = await saveNewClass(
                connection,
                buildUniqueClass(),
            );
            const courseId = await saveNewCourse(connection, buildNewCourse());
            const lessonId = await saveNewLesson(
                connection,
                buildNewLesson(courseId),
            );
            await assignCoursesToClassInDb(
                connection,
                classId,
                new Set([courseId]),
            );
            await assignCoursesToClassInDb(
                connection,
                otherClassId,
                new Set([courseId]),
            );
            await upsertLessonRelease(
                connection,
                classId,
                lessonId,
                releaseDate,
            );
            await upsertLessonRelease(
                connection,
                otherClassId,
                lessonId,
                releaseDate,
            );

            // Act
            await removeCoursesFromClassInDb(
                connection,
                classId,
                new Set([courseId]),
            );
            const otherClassRows = await findReleaseRows(otherClassId);

            // Assert
            expect(await findReleaseRows(classId)).toHaveLength(0);
            expect(await findAssignedCourseIds(otherClassId)).toEqual([
                courseId,
            ]);
            expect(otherClassRows).toHaveLength(1);
            expect(otherClassRows[0].lesson_id).toBe(lessonId);
        });

        it("should still unassign a course whose lessons have no release date", async () => {
            // Arrange
            const classId = await saveNewClass(connection, buildUniqueClass());
            const courseId = await saveNewCourse(connection, buildNewCourse());
            await saveNewLesson(connection, buildNewLesson(courseId));
            await assignCoursesToClassInDb(
                connection,
                classId,
                new Set([courseId]),
            );

            // Act
            await removeCoursesFromClassInDb(
                connection,
                classId,
                new Set([courseId]),
            );

            // Assert
            expect(await findAssignedCourseIds(classId)).toHaveLength(0);
        });

        it("should keep every release date when the list of course ids is empty", async () => {
            // Arrange
            const classId = await saveNewClass(connection, buildUniqueClass());
            const courseId = await saveNewCourse(connection, buildNewCourse());
            const lessonId = await saveNewLesson(
                connection,
                buildNewLesson(courseId),
            );
            await assignCoursesToClassInDb(
                connection,
                classId,
                new Set([courseId]),
            );
            await upsertLessonRelease(
                connection,
                classId,
                lessonId,
                releaseDate,
            );

            // Act
            await removeCoursesFromClassInDb(connection, classId, new Set([]));

            // Assert
            expect(await findAssignedCourseIds(classId)).toEqual([courseId]);
            expect(await findReleaseRows(classId)).toHaveLength(1);
        });
    });
});

describe("findCoursesByClassId", () => {
    it("should return the courses assigned to a class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildNewClass());
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        const courseId2 = await saveNewCourse(connection, buildNewCourse());
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId1, courseId2]),
        );

        // Act
        const courses = await findCoursesByClassId(connection, classId);

        // Assert
        expect(courses).toHaveLength(2);
        expect(courses[0].id).toEqual(courseId1);
        expect(courses[1].id).toEqual(courseId2);
    });

    it("should return an empty array when no courses are assigned to the class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildNewClass());

        // Act
        const courses = await findCoursesByClassId(connection, classId);

        // Assert
        expect(courses).toHaveLength(0);
    });

    it("should return an empty array when classId is unknown", async () => {
        // Act
        const courses = await findCoursesByClassId(connection, INEXISTANT_ID);

        // Assert
        expect(courses).toHaveLength(0);
    });

    it("should return only active courses assigned to a class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildNewClass());
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        const courseId2 = await saveNewCourse(connection, buildNewCourse());
        const courseId3 = await saveNewCourse(connection, buildNewCourse());
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId1, courseId2, courseId3]),
        );
        await connection.execute<RowDataPacket[]>(
            "UPDATE courses SET deleted_at = NOW() " +
                "WHERE id = ? AND deleted_at IS NULL;",
            [courseId3],
        );

        // Act
        const courses = await findCoursesByClassId(connection, classId);

        // Assert
        expect(courses).toHaveLength(2);
        expect(courses[0].id).toEqual(courseId1);
        expect(courses[1].id).toEqual(courseId2);
    });
});

describe("findAllCourseWithLessonsByCourseIdAndClassId", () => {
    it("should return the lessons with available_from for a specific course and class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildNewClass());
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        const newLesson1 = buildNewLesson(courseId1);
        const newLesson2 = buildNewLesson(courseId1);
        const newLesson3 = buildNewLesson(courseId1);
        const lessonId1 = await saveNewLesson(connection, newLesson1);
        const lessonId2 = await saveNewLesson(connection, newLesson2);
        const lessonId3 = await saveNewLesson(connection, newLesson3);
        const releaseDate = new Date("2024-01-01T00:00:00Z");
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId1]),
        );
        await connection.execute<RowDataPacket[]>(
            `INSERT INTO lesson_release (lesson_id, class_id, available_from)
                     VALUES (?, ?, ?)`,
            [lessonId2, classId, releaseDate],
        );
        await connection.execute<RowDataPacket[]>(
            `UPDATE lessons SET deleted_at = NOW() WHERE id = ?`,
            [lessonId3],
        );

        // Act
        const lessons = await findAllCourseWithLessonsByCourseIdAndClassId(
            connection,
            courseId1,
            classId,
        );

        // Assert
        expect(lessons).toHaveLength(2);
        expect(lessons).toEqual([
            {
                id: lessonId1,
                courseId: courseId1,
                title: newLesson1.title,
                position: newLesson1.position,
                availableFrom: null,
            },
            {
                id: lessonId2,
                courseId: courseId1,
                title: newLesson2.title,
                position: newLesson2.position,
                availableFrom: releaseDate,
            },
        ]);
    });

    it("should return null when classId is unknown", async () => {
        // Arrange
        const courseId1 = await saveNewCourse(connection, buildNewCourse());

        // Act
        const lessons = await findAllCourseWithLessonsByCourseIdAndClassId(
            connection,
            courseId1,
            INEXISTANT_ID,
        );

        // Assert
        expect(lessons).toBeNull();
    });

    it("should return null when courseId is unknown", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildNewClass());

        // Act
        const lessons = await findAllCourseWithLessonsByCourseIdAndClassId(
            connection,
            INEXISTANT_ID,
            classId,
        );

        // Assert
        expect(lessons).toBeNull();
    });

    it("should return null when the course is not assigned to the class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildNewClass());
        const courseId1 = await saveNewCourse(connection, buildNewCourse());

        // Act
        const lessons = await findAllCourseWithLessonsByCourseIdAndClassId(
            connection,
            courseId1,
            classId,
        );

        // Assert
        expect(lessons).toBeNull();
    });

    it("should return null when the course is soft deleted", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildNewClass());
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId1]),
        );
        await connection.execute<RowDataPacket[]>(
            `UPDATE courses SET deleted_at = NOW() WHERE id = ?`,
            [courseId1],
        );

        // Act
        const lessons = await findAllCourseWithLessonsByCourseIdAndClassId(
            connection,
            courseId1,
            classId,
        );

        // Assert
        expect(lessons).toBeNull();
    });

    it("should return a single placeholder row when the course is assigned but has no lessons", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildNewClass());
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId1]),
        );

        // Act
        const lessons = await findAllCourseWithLessonsByCourseIdAndClassId(
            connection,
            courseId1,
            classId,
        );

        // Assert
        expect(lessons).toEqual([
            {
                id: null,
                courseId: null,
                title: null,
                position: null,
                availableFrom: null,
            },
        ]);
    });

    it("should return a single placeholder row when all lessons are soft deleted", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildNewClass());
        const courseId1 = await saveNewCourse(connection, buildNewCourse());
        const lessonId = await saveNewLesson(
            connection,
            buildNewLesson(courseId1),
        );
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId1]),
        );
        await connection.execute(
            `UPDATE lessons SET deleted_at = NOW() WHERE id = ?`,
            [lessonId],
        );

        // Act
        const lessons = await findAllCourseWithLessonsByCourseIdAndClassId(
            connection,
            courseId1,
            classId,
        );

        // Assert
        expect(lessons).toEqual([
            {
                id: null,
                courseId: null,
                title: null,
                position: null,
                availableFrom: null,
            },
        ]);
    });
});

function buildUniqueClass(): NewClassRoom {
    return { name: `class ${randomUUID()}` };
}

async function findAssignedCourseIds(classId: number): Promise<number[]> {
    const [rows] = await connection.execute<RowDataPacket[]>(
        "SELECT course_id FROM class_courses WHERE class_id = ? ORDER BY course_id",
        [classId],
    );
    return rows.map((row) => row.course_id);
}

async function findReleaseRows(classId: number): Promise<RowDataPacket[]> {
    const [rows] = await connection.execute<RowDataPacket[]>(
        `SELECT lesson_id, class_id, available_from
         FROM lesson_release WHERE class_id = ? ORDER BY lesson_id`,
        [classId],
    );
    return rows;
}

describe("isCourseAssignedToClass", () => {
    it("should return true when the course is assigned to the class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildUniqueClass());
        const courseId = await saveNewCourse(connection, buildNewCourse());
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );

        // Act
        const assigned = await isCourseAssignedToClass(
            connection,
            classId,
            courseId,
        );

        // Assert
        expect(assigned).toBe(true);
    });

    it("should return false when the course is only assigned to another class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildUniqueClass());
        const otherClassId = await saveNewClass(connection, buildUniqueClass());
        const courseId = await saveNewCourse(connection, buildNewCourse());
        await assignCoursesToClassInDb(
            connection,
            otherClassId,
            new Set([courseId]),
        );

        // Act
        const assigned = await isCourseAssignedToClass(
            connection,
            classId,
            courseId,
        );

        // Assert
        expect(assigned).toBe(false);
    });

    it("should return false when the class has other courses but not this one", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildUniqueClass());
        const assignedCourseId = await saveNewCourse(
            connection,
            buildNewCourse(),
        );
        const otherCourseId = await saveNewCourse(connection, buildNewCourse());
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([assignedCourseId]),
        );

        // Act
        const assigned = await isCourseAssignedToClass(
            connection,
            classId,
            otherCourseId,
        );

        // Assert
        expect(assigned).toBe(false);
    });

    it.each([
        { name: "the class", classUnknown: true, courseUnknown: false },
        { name: "the course", classUnknown: false, courseUnknown: true },
        { name: "both ids", classUnknown: true, courseUnknown: true },
    ])(
        "should return false when $name does not exist",
        async ({ classUnknown, courseUnknown }) => {
            // Arrange
            const classId = classUnknown
                ? INEXISTANT_ID
                : await saveNewClass(connection, buildUniqueClass());
            const courseId = courseUnknown
                ? INEXISTANT_ID
                : await saveNewCourse(connection, buildNewCourse());

            // Act
            const assigned = await isCourseAssignedToClass(
                connection,
                classId,
                courseId,
            );

            // Assert
            expect(assigned).toBe(false);
        },
    );
});

describe("upsertLessonRelease", () => {
    const releaseDate = new Date("2030-01-15T09:30:00Z");
    const laterDate = new Date("2030-02-20T18:45:00Z");

    it("should insert a release row for the lesson and the class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildUniqueClass());
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const lessonId = await saveNewLesson(
            connection,
            buildNewLesson(courseId),
        );

        // Act
        await upsertLessonRelease(connection, classId, lessonId, releaseDate);
        const rows = await findReleaseRows(classId);

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].lesson_id).toBe(lessonId);
        expect(rows[0].class_id).toBe(classId);
        // stored in UTC and read back as the same instant, whatever the timezone of the machine
        expect(rows[0].available_from).toEqual(releaseDate);
    });

    it("should move the date without adding a row when a release already exists", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildUniqueClass());
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const lessonId = await saveNewLesson(
            connection,
            buildNewLesson(courseId),
        );
        await upsertLessonRelease(connection, classId, lessonId, releaseDate);

        // Act
        await upsertLessonRelease(connection, classId, lessonId, laterDate);
        const rows = await findReleaseRows(classId);

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].available_from).toEqual(laterDate);
    });

    it("should keep the release of the same lesson for another class untouched", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildUniqueClass());
        const otherClassId = await saveNewClass(connection, buildUniqueClass());
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const lessonId = await saveNewLesson(
            connection,
            buildNewLesson(courseId),
        );
        await upsertLessonRelease(
            connection,
            otherClassId,
            lessonId,
            releaseDate,
        );

        // Act
        await upsertLessonRelease(connection, classId, lessonId, laterDate);
        const rows = await findReleaseRows(classId);
        const otherRows = await findReleaseRows(otherClassId);

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].available_from).toEqual(laterDate);
        expect(otherRows).toHaveLength(1);
        expect(otherRows[0].available_from).toEqual(releaseDate);
    });

    it("should be returned as availableFrom by findAllCourseWithLessonsByCourseIdAndClassId", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildUniqueClass());
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const lessonId = await saveNewLesson(
            connection,
            buildNewLesson(courseId),
        );
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );

        // Act
        await upsertLessonRelease(connection, classId, lessonId, releaseDate);
        const lessons = await findAllCourseWithLessonsByCourseIdAndClassId(
            connection,
            courseId,
            classId,
        );

        // Assert
        expect(lessons).toHaveLength(1);
        expect(lessons?.[0].id).toBe(lessonId);
        expect(lessons?.[0].availableFrom).toEqual(releaseDate);
    });

    it("should reject with a foreign key error when the lesson does not exist", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildUniqueClass());

        // Act & Assert
        await expect(
            upsertLessonRelease(
                connection,
                classId,
                INEXISTANT_ID,
                releaseDate,
            ),
        ).rejects.toMatchObject({ code: "ER_NO_REFERENCED_ROW_2" });
    });

    it("should reject with a foreign key error when the class does not exist", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const lessonId = await saveNewLesson(
            connection,
            buildNewLesson(courseId),
        );

        // Act & Assert
        await expect(
            upsertLessonRelease(
                connection,
                INEXISTANT_ID,
                lessonId,
                releaseDate,
            ),
        ).rejects.toMatchObject({ code: "ER_NO_REFERENCED_ROW_2" });
    });
});

describe("deleteLessonRelease", () => {
    const releaseDate = new Date("2030-01-15T09:30:00Z");

    it("should remove only the release of that lesson for that class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildUniqueClass());
        const otherClassId = await saveNewClass(connection, buildUniqueClass());
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const lessonId = await saveNewLesson(
            connection,
            buildNewLesson(courseId),
        );
        const otherLessonId = await saveNewLesson(
            connection,
            buildNewLesson(courseId),
        );
        await upsertLessonRelease(connection, classId, lessonId, releaseDate);
        await upsertLessonRelease(
            connection,
            classId,
            otherLessonId,
            releaseDate,
        );
        await upsertLessonRelease(
            connection,
            otherClassId,
            lessonId,
            releaseDate,
        );

        // Act
        await deleteLessonRelease(connection, classId, lessonId);
        const rows = await findReleaseRows(classId);
        const otherClassRows = await findReleaseRows(otherClassId);

        // Assert
        expect(rows).toHaveLength(1);
        expect(rows[0].lesson_id).toBe(otherLessonId);
        expect(otherClassRows).toHaveLength(1);
        expect(otherClassRows[0].lesson_id).toBe(lessonId);
    });

    it("should do nothing when the lesson has no release for that class", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildUniqueClass());
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const lessonId = await saveNewLesson(
            connection,
            buildNewLesson(courseId),
        );

        // Act & Assert
        await expect(
            deleteLessonRelease(connection, classId, lessonId),
        ).resolves.toBeUndefined();
        expect(await findReleaseRows(classId)).toHaveLength(0);
    });

    it("should make the lesson available immediately again (availableFrom back to null)", async () => {
        // Arrange
        const classId = await saveNewClass(connection, buildUniqueClass());
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const lessonId = await saveNewLesson(
            connection,
            buildNewLesson(courseId),
        );
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        await upsertLessonRelease(connection, classId, lessonId, releaseDate);

        // Act
        await deleteLessonRelease(connection, classId, lessonId);
        const lessons = await findAllCourseWithLessonsByCourseIdAndClassId(
            connection,
            courseId,
            classId,
        );

        // Assert
        expect(lessons).toHaveLength(1);
        expect(lessons?.[0].availableFrom).toBeNull();
    });
});