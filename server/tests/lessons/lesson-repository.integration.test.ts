import type {
    Pool,
    PoolConnection,
    RowDataPacket,
    ResultSetHeader,
} from "mysql2/promise";
import type { Lesson } from "../../src/lessons/lesson-types";
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll,
    beforeEach,
    afterEach,
} from "vitest";
import { Role } from "../../src/users/user-types";
import { createMysqlPool } from "../../src/databases/mysql-connection";
import { readMysqlConfig } from "../../src/databases/mysql-config";
import {
    saveNewLesson,
    findLessonById,
    hardDeleteLesson,
    updateLessonInDb,
    findLessonAvailableToStudent,
    softDeleteLessonInDb,
    findPreviousLessonId,
    listLessonSummariesByCourse,
} from "../../src/lessons/lesson-repository";
import { saveNewCourse } from "../../src/courses/course-repository";
import { CourseNotFoundError } from "../../src/courses/course-error";
import { randomUUID } from "crypto";
import { buildNewCourse } from "../helpers/course-fixtures";
import { buildNewLesson, buildLesson } from "../helpers/lesson-fixtures";
import { AlreadyExistsLessonError } from "../../src/lessons/lesson-error";

let pool: Pool;
let connection: PoolConnection;
const newCourse = buildNewCourse();
const INEXISTANT_ID = 999_999_999;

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

describe("saveNewLesson", () => {
    it("should insert the lesson when the new lesson is valid", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const newLesson = buildNewLesson(courseId);

        // Act
        const id = await saveNewLesson(connection, newLesson);

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT id, course_id, title, `position` FROM lessons WHERE id = ?",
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

    it("should throw CourseNotFoundError when the course id is unknown", async () => {
        // Arrange
        const newLesson = buildNewLesson(0);

        // Act & Assert
        await expect(
            saveNewLesson(connection, newLesson),
        ).rejects.toBeInstanceOf(CourseNotFoundError);

        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT id FROM lessons WHERE course_id = ?",
            [newLesson.courseId],
        );

        expect(rows).toHaveLength(0);
    });

    it("should throw AlreadyExistsLessonError when the course already has a lesson with that title", async () => {
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const newLesson = buildNewLesson(courseId);
        await saveNewLesson(connection, newLesson);

        await expect(
            saveNewLesson(connection, { ...newLesson, position: 99 }),
        ).rejects.toBeInstanceOf(AlreadyExistsLessonError);
    });

    it("should allow the same title in two different courses", async () => {
        const courseA = await saveNewCourse(connection, buildNewCourse());
        const courseB = await saveNewCourse(connection, buildNewCourse());
        const lesson = buildNewLesson(courseA);

        await saveNewLesson(connection, lesson);

        await expect(
            saveNewLesson(connection, { ...lesson, courseId: courseB }),
        ).resolves.toBeTypeOf("number");
    });

    it("should throw AlreadyExistsLessonError when an archived lesson has the same title", async () => {
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const lesson = buildNewLesson(courseId);
        const id = await saveNewLesson(connection, lesson);
        await connection.execute(
            "UPDATE lessons SET deleted_at = UTC_TIMESTAMP() WHERE id = ?",
            [id],
        );

        await expect(saveNewLesson(connection, lesson)).rejects.toBeInstanceOf(
            AlreadyExistsLessonError,
        );
    });

    it("should keep the driver error as the cause of AlreadyExistsLessonError", async () => {
        const courseId = await saveNewCourse(connection, buildNewCourse());
        const lesson = buildNewLesson(courseId);
        await saveNewLesson(connection, lesson);

        const error = await saveNewLesson(connection, lesson).catch((e) => e);

        expect((error.cause as { code?: string }).code).toBe("ER_DUP_ENTRY");
    });
});

describe("findLessonById", () => {
    it("should return the lesson when it exists", async () => {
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

    it("should return null when the lesson id is unknown", async () => {
        // Act
        const lesson = await findLessonById(pool, 0);

        // Assert
        expect(lesson).toBeNull();
    });
});

describe("hardDeleteLesson", () => {
    it("should delete the row when the lesson exists", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const id = await saveNewLesson(connection, buildNewLesson(courseId));

        // Act
        const wasDeleted = await hardDeleteLesson(connection, id);

        // raw read: the row must be gone, not just hidden
        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT id FROM lessons WHERE id = ?",
            [id],
        );

        // Assert
        expect(wasDeleted).toBe(true);
        expect(rows).toHaveLength(0);
    });

    it("should return false when the lesson id is unknown", async () => {
        // Arrange
        const id = 0;

        // Act
        const wasDeleted = await hardDeleteLesson(connection, id);

        // Assert
        expect(wasDeleted).toBe(false);
    });

    it("should delete a lesson that was soft-deleted", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const id = await saveNewLesson(connection, buildNewLesson(courseId));
        // Manually soft delete the lesson
        await connection.execute<RowDataPacket[]>(
            "UPDATE lessons SET deleted_at = NOW() " +
                "WHERE id = ? AND deleted_at IS NULL;",
            [id],
        );

        // Act
        const wasDeleted = await hardDeleteLesson(connection, id);

        // raw read: the row must be gone, not just hidden
        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT id FROM lessons WHERE id = ?",
            [id],
        );

        // Assert
        expect(wasDeleted).toBe(true);
        expect(rows).toHaveLength(0);
    });
});

describe("updateLessonInDb", () => {
    it("should update the lesson when the lesson exists", async () => {
        // Arrange
        const createdCourseId = await saveNewCourse(connection, newCourse);
        const lesson = buildNewLesson(createdCourseId);
        const id = await saveNewLesson(connection, lesson);

        const updatedLesson: Lesson = {
            id,
            courseId: createdCourseId,
            title: "Updated lesson title",
            position: 3,
        };

        // Act
        const result = await updateLessonInDb(connection, updatedLesson);

        // Assert
        expect(result).toEqual(updatedLesson);
    });

    it("should update the courseId when the new course exists", async () => {
        // Arrange
        const originalCourseId = await saveNewCourse(connection, newCourse);
        const newCourseId = await saveNewCourse(connection, {
            title: "Another course",
            description: "Another description",
        });

        const id = await saveNewLesson(
            connection,
            buildNewLesson(originalCourseId),
        );

        const updatedLesson: Lesson = {
            id,
            courseId: newCourseId,
            title: "Definitely learn something",
            position: 1,
        };

        // Act
        const result = await updateLessonInDb(connection, updatedLesson);

        // Assert
        expect(result).toEqual(updatedLesson);
    });

    it("should throw CourseNotFoundError when the new course does not exist", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const newLesson = buildNewLesson(courseId)
        const id = await saveNewLesson(connection, newLesson);

        const updatedLesson: Lesson = {
            id,
            courseId: INEXISTANT_ID,
            title: "Updated lesson title",
            position: 2,
        };

        // Act & Assert
        await expect(
            updateLessonInDb(connection, updatedLesson),
        ).rejects.toBeInstanceOf(CourseNotFoundError);

        // Verify that the original lesson remains unchanged
        const result = await findLessonById(connection, id);
        expect(result).toEqual({id, ...newLesson});
    });

    it("should return null when the lesson does not exist", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);

        const lesson: Lesson = {
            id: 0,
            courseId,
            title: "Updated lesson title",
            position: 2,
        };

        // Act
        const result = await updateLessonInDb(connection, lesson);

        // Assert
        expect(result).toBeNull();
    });

    it("should return null when the lesson is soft-deleted", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const id = await saveNewLesson(connection, buildNewLesson(courseId));

        await connection.execute(
            "UPDATE lessons SET deleted_at = NOW() WHERE id = ?",
            [id],
        );

        const updatedLesson: Lesson = {
            id,
            courseId,
            title: "Updated lesson title",
            position: 2,
        };

        // Act
        const result = await updateLessonInDb(connection, updatedLesson);

        // Assert
        expect(result).toBeNull();
    });

    it("should return the lesson when the submitted metadata is unchanged", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const id = await saveNewLesson(connection, buildNewLesson(courseId));

        const lesson = buildLesson(id, courseId);

        // Act
        const result = await updateLessonInDb(connection, lesson);

        // Assert
        expect(result).toEqual(lesson);
    });
});

describe("findLessonAvailableToStudent", () => {
    const NOW = new Date("2026-06-01T12:00:00.000Z");
    const PAST = new Date("2026-05-01T12:00:00.000Z");
    const FUTURE = new Date("2026-07-01T12:00:00.000Z");

    // ids created by a test, deleted afterwards in an order the foreign keys accept
    const created = {
        lessons: [] as number[],
        courses: [] as number[],
        classes: [] as number[],
        users: [] as number[],
    };

    afterEach(async () => {
        // lesson_release, class_members and class_courses go away with their parents (ON DELETE CASCADE)
        await deleteAll("lessons", created.lessons);
        await deleteAll("courses", created.courses);
        await deleteAll("classes", created.classes);
        await deleteAll("users", created.users);
        created.lessons = [];
        created.courses = [];
        created.classes = [];
        created.users = [];
    });

    async function deleteAll(table: string, ids: number[]) {
        if (ids.length === 0) return;
        const placeholders = ids.map(() => "?").join(", ");
        await pool.execute(
            `DELETE FROM ${table} WHERE id IN (${placeholders})`,
            ids,
        );
    }

    async function insert(sql: string, params: unknown[]): Promise<number> {
        const [result] = await pool.execute<ResultSetHeader>(
            sql,
            params as never[],
        );
        return result.insertId;
    }

    // unique names: these tables have unique constraints on email and name
    const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    async function createStudent(): Promise<number> {
        const id = await insert(
            "INSERT INTO users (lastname, firstname, email, password_hash, `role`) VALUES (?, ?, ?, ?, ?)",
            [
                "Doe",
                "Jane",
                `student-${unique()}@test.local`,
                "hash",
                Role.Student,
            ],
        );
        created.users.push(id);
        return id;
    }

    async function createClass(): Promise<number> {
        const id = await insert("INSERT INTO classes (name) VALUES (?)", [
            `class-${unique()}`,
        ]);
        created.classes.push(id);
        return id;
    }

    async function createCourse(
        deletedAt: Date | null = null,
    ): Promise<number> {
        const id = await insert(
            "INSERT INTO courses (title, deleted_at) VALUES (?, ?)",
            [`Course-${unique()}`, deletedAt],
        );
        created.courses.push(id);
        return id;
    }

    async function createLesson(
        courseId: number,
        deletedAt: Date | null = null,
    ): Promise<number> {
        const id = await insert(
            "INSERT INTO lessons (course_id, title, `position`, deleted_at) VALUES (?, ?, ?, ?)",
            [courseId, "Lesson", 1, deletedAt],
        );
        created.lessons.push(id);
        return id;
    }

    const addToClass = (classId: number, userId: number) =>
        insert("INSERT INTO class_members (class_id, user_id) VALUES (?, ?)", [
            classId,
            userId,
        ]);

    const assignCourse = (classId: number, courseId: number) =>
        insert(
            "INSERT INTO class_courses (class_id, course_id) VALUES (?, ?)",
            [classId, courseId],
        );

    const release = (lessonId: number, classId: number, availableFrom: Date) =>
        insert(
            "INSERT INTO lesson_release (lesson_id, class_id, available_from) VALUES (?, ?, ?)",
            [lessonId, classId, availableFrom],
        );

    // the common setup: a student in a class that has the course, with one lesson in it
    async function createAccessibleLesson() {
        const userId = await createStudent();
        const classId = await createClass();
        const courseId = await createCourse();
        const lessonId = await createLesson(courseId);
        await addToClass(classId, userId);
        await assignCourse(classId, courseId);
        return { userId, classId, courseId, lessonId };
    }

    it("should return the lesson with a null availableFrom when it has no release date", async () => {
        const { userId, courseId, lessonId } = await createAccessibleLesson();

        const result = await findLessonAvailableToStudent(
            pool,
            userId,
            courseId,
            lessonId,
            NOW,
        );

        expect(result).toEqual({
            id: lessonId,
            courseId,
            title: "Lesson",
            position: 1,
            availableFrom: null,
        });
    });

    it("should return the lesson with its release date when the date is already passed", async () => {
        const { userId, classId, courseId, lessonId } =
            await createAccessibleLesson();
        await release(lessonId, classId, PAST);

        const result = await findLessonAvailableToStudent(
            pool,
            userId,
            courseId,
            lessonId,
            NOW,
        );

        expect(result?.id).toBe(lessonId);
        expect(result?.availableFrom).toEqual(PAST);
    });

    it("should return the lesson when the release date is exactly now", async () => {
        const { userId, classId, courseId, lessonId } =
            await createAccessibleLesson();
        await release(lessonId, classId, NOW);

        const result = await findLessonAvailableToStudent(
            pool,
            userId,
            courseId,
            lessonId,
            NOW,
        );

        expect(result?.id).toBe(lessonId);
    });

    it("should return null when the release date is not reached yet", async () => {
        const { userId, classId, courseId, lessonId } =
            await createAccessibleLesson();
        await release(lessonId, classId, FUTURE);

        expect(
            await findLessonAvailableToStudent(
                pool,
                userId,
                courseId,
                lessonId,
                NOW,
            ),
        ).toBeNull();
    });

    it("should use the release date of the student's own class, not another class's", async () => {
        const { userId, classId, courseId, lessonId } =
            await createAccessibleLesson();
        const otherClassId = await createClass();
        await assignCourse(otherClassId, courseId);
        await release(lessonId, classId, PAST); // mine: released
        await release(lessonId, otherClassId, FUTURE); // theirs: locked

        const result = await findLessonAvailableToStudent(
            pool,
            userId,
            courseId,
            lessonId,
            NOW,
        );

        expect(result?.availableFrom).toEqual(PAST);
    });

    it("should return null when the other class's date is the open one and mine is locked", async () => {
        const { userId, classId, courseId, lessonId } =
            await createAccessibleLesson();
        const otherClassId = await createClass();
        await assignCourse(otherClassId, courseId);
        await release(lessonId, classId, FUTURE); // mine: locked
        await release(lessonId, otherClassId, PAST); // theirs: released

        expect(
            await findLessonAvailableToStudent(
                pool,
                userId,
                courseId,
                lessonId,
                NOW,
            ),
        ).toBeNull();
    });

    it("should return null when the student is not in any class", async () => {
        const userId = await createStudent();
        const classId = await createClass();
        const courseId = await createCourse();
        const lessonId = await createLesson(courseId);
        await assignCourse(classId, courseId); // the course is assigned, but not to this student

        expect(
            await findLessonAvailableToStudent(
                pool,
                userId,
                courseId,
                lessonId,
                NOW,
            ),
        ).toBeNull();
    });

    it("should return null when the student's class does not have the course", async () => {
        const userId = await createStudent();
        const classId = await createClass();
        const courseId = await createCourse();
        const lessonId = await createLesson(courseId);
        await addToClass(classId, userId); // in a class, but no course assigned

        expect(
            await findLessonAvailableToStudent(
                pool,
                userId,
                courseId,
                lessonId,
                NOW,
            ),
        ).toBeNull();
    });

    it("should return null when the course is assigned to another class only", async () => {
        const userId = await createStudent();
        const myClassId = await createClass();
        const otherClassId = await createClass();
        const courseId = await createCourse();
        const lessonId = await createLesson(courseId);
        await addToClass(myClassId, userId);
        await assignCourse(otherClassId, courseId);

        expect(
            await findLessonAvailableToStudent(
                pool,
                userId,
                courseId,
                lessonId,
                NOW,
            ),
        ).toBeNull();
    });

    it("should return null when the lesson does not belong to the course in the URL", async () => {
        const { userId, classId, lessonId } = await createAccessibleLesson();
        const otherCourseId = await createCourse();
        await assignCourse(classId, otherCourseId); // the student has access to both courses

        expect(
            await findLessonAvailableToStudent(
                pool,
                userId,
                otherCourseId,
                lessonId,
                NOW,
            ),
        ).toBeNull();
    });

    it("should return null when the lesson is archived", async () => {
        const userId = await createStudent();
        const classId = await createClass();
        const courseId = await createCourse();
        const lessonId = await createLesson(courseId, PAST);
        await addToClass(classId, userId);
        await assignCourse(classId, courseId);

        expect(
            await findLessonAvailableToStudent(
                pool,
                userId,
                courseId,
                lessonId,
                NOW,
            ),
        ).toBeNull();
    });

    it("should return null when the course is archived", async () => {
        const userId = await createStudent();
        const classId = await createClass();
        const courseId = await createCourse(PAST);
        const lessonId = await createLesson(courseId);
        await addToClass(classId, userId);
        await assignCourse(classId, courseId);

        expect(
            await findLessonAvailableToStudent(
                pool,
                userId,
                courseId,
                lessonId,
                NOW,
            ),
        ).toBeNull();
    });

    it("should return null when the lesson does not exist", async () => {
        const { userId, courseId } = await createAccessibleLesson();

        expect(
            await findLessonAvailableToStudent(
                pool,
                userId,
                courseId,
                999_999_999,
                NOW,
            ),
        ).toBeNull();
    });

    it("should not give a lesson to a student of another class when asked with their own id", async () => {
        const { courseId, lessonId } = await createAccessibleLesson();
        const strangerId = await createStudent(); // never added to any class

        expect(
            await findLessonAvailableToStudent(
                pool,
                strangerId,
                courseId,
                lessonId,
                NOW,
            ),
        ).toBeNull();
    });

    it("should return null when the student is archived", async () => {
        const { userId, courseId, lessonId } = await createAccessibleLesson();
        await pool.execute("UPDATE users SET deleted_at = ? WHERE id = ?", [
            PAST,
            userId,
        ]);

        expect(
            await findLessonAvailableToStudent(
                pool,
                userId,
                courseId,
                lessonId,
                NOW,
            ),
        ).toBeNull();
    });
});

describe("softDeleteLessonInDb", () => {
    // raw read: does not depend on findLessonById, which hides archived lessons
    async function readDeletedAt(lessonId: number) {
        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT deleted_at FROM lessons WHERE id = ?",
            [lessonId],
        );
        return rows[0]; // undefined when the row does not exist
    }

    it("should archive the lesson and return true when it exists", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const id = await saveNewLesson(connection, buildNewLesson(courseId));

        // Act
        const wasDeleted = await softDeleteLessonInDb(connection, id);

        // Assert
        const row = await readDeletedAt(id);
        expect(wasDeleted).toBe(true);
        expect(row).toBeDefined(); // the row is still there: archived, not removed
        expect(row.deleted_at).not.toBeNull();
    });

    it("should hide the lesson from findLessonById once archived", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const id = await saveNewLesson(connection, buildNewLesson(courseId));

        // Act
        await softDeleteLessonInDb(connection, id);

        // Assert
        expect(await findLessonById(connection, id)).toBeNull();
    });

    it("should return false when the lesson id is unknown", async () => {
        // Act
        const wasDeleted = await softDeleteLessonInDb(connection, 0);

        // Assert
        expect(wasDeleted).toBe(false);
    });

    it("should return false and keep the original date when the lesson is already archived", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const id = await saveNewLesson(connection, buildNewLesson(courseId));
        await connection.execute(
            "UPDATE lessons SET deleted_at = '2020-01-01 00:00:00' WHERE id = ?",
            [id],
        );

        // Act
        const wasDeleted = await softDeleteLessonInDb(connection, id);

        // Assert: formatted by MySQL, so the check does not depend on timezone conversion
        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT DATE_FORMAT(deleted_at, '%Y-%m-%d %H:%i:%s') AS deleted_at FROM lessons WHERE id = ?",
            [id],
        );
        expect(wasDeleted).toBe(false);
        expect(rows[0].deleted_at).toBe("2020-01-01 00:00:00");
    });

    it("should only archive the requested lesson", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const archivedId = await saveNewLesson(
            connection,
            buildNewLesson(courseId),
        );
        const keptId = await saveNewLesson(
            connection,
            buildNewLesson(courseId),
        );

        // Act
        await softDeleteLessonInDb(connection, archivedId);

        // Assert
        expect((await readDeletedAt(archivedId)).deleted_at).not.toBeNull();
        expect((await readDeletedAt(keptId)).deleted_at).toBeNull();
    });

    it("should not archive the course the lesson belongs to", async () => {
        // Arrange
        const courseId = await saveNewCourse(connection, newCourse);
        const id = await saveNewLesson(connection, buildNewLesson(courseId));

        // Act
        await softDeleteLessonInDb(connection, id);

        // Assert
        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT deleted_at FROM courses WHERE id = ?",
            [courseId],
        );
        expect(rows[0].deleted_at).toBeNull();
    });
});

describe("findPreviousLessonId", () => {
    // one course with three lessons at positions 1, 2 and 3
    async function createCourseWithThreeLessons() {
        const courseId = await saveNewCourse(connection, {
            title: `Some random course ${randomUUID()}`,
            description: "trust me you'll learn something",
        });
        const ids: number[] = [];
        for (const position of [1, 2, 3]) {
            ids.push(
                await saveNewLesson(connection, {
                    courseId,
                    title: `Lesson ${position}`,
                    position,
                }),
            );
        }
        return { courseId, ids };
    }

    it("should return the lesson just before in the same course", async () => {
        // Arrange
        const { courseId, ids } = await createCourseWithThreeLessons();

        // Act
        const previous = await findPreviousLessonId(connection, courseId, 3);

        // Assert
        expect(previous).toBe(ids[1]);
    });

    it("should return null for the first lesson of the course", async () => {
        // Arrange
        const { courseId } = await createCourseWithThreeLessons();

        // Act
        const previous = await findPreviousLessonId(connection, courseId, 1);

        // Assert
        expect(previous).toBeNull();
    });

    it("should skip an archived lesson", async () => {
        // Arrange: lesson 2 is archived, so lesson 1 comes before lesson 3
        const { courseId, ids } = await createCourseWithThreeLessons();
        await softDeleteLessonInDb(connection, ids[1]);

        // Act
        const previous = await findPreviousLessonId(connection, courseId, 3);

        // Assert
        expect(previous).toBe(ids[0]);
    });
});

describe("listLessonSummariesByCourse", () => {
    async function createCourse(): Promise<number> {
        return saveNewCourse(connection, {
            title: `Some random course ${randomUUID()}`,
            description: null,
        });
    }

    it("should return the lessons of the course sorted by position", async () => {
        // Arrange: saved in the wrong order on purpose
        const courseId = await createCourse();
        const third = await saveNewLesson(connection, { courseId, title: "Third", position: 3 });
        const first = await saveNewLesson(connection, { courseId, title: "First", position: 1 });
        const second = await saveNewLesson(connection, { courseId, title: "Second", position: 2 });

        // Act
        const lessons = await listLessonSummariesByCourse(connection, courseId);

        // Assert
        expect(lessons).toEqual([
            { id: first, courseId, title: "First", position: 1 },
            { id: second, courseId, title: "Second", position: 2 },
            { id: third, courseId, title: "Third", position: 3 },
        ]);
    });

    it("should put the oldest lesson first when two lessons have the same position", async () => {
        // Arrange
        const courseId = await createCourse();
        const older = await saveNewLesson(connection, { courseId, title: "Older", position: 1 });
        const newer = await saveNewLesson(connection, { courseId, title: "Newer", position: 1 });

        // Act
        const lessons = await listLessonSummariesByCourse(connection, courseId);

        // Assert
        expect(lessons.map((lesson) => lesson.id)).toEqual([older, newer]);
    });

    it("should leave out the archived lessons", async () => {
        // Arrange
        const courseId = await createCourse();
        const kept = await saveNewLesson(connection, { courseId, title: "Kept", position: 1 });
        const archived = await saveNewLesson(connection, { courseId, title: "Archived", position: 2 });
        await softDeleteLessonInDb(connection, archived);

        // Act
        const lessons = await listLessonSummariesByCourse(connection, courseId);

        // Assert
        expect(lessons.map((lesson) => lesson.id)).toEqual([kept]);
    });

    it("should not return the lessons of another course", async () => {
        // Arrange
        const courseId = await createCourse();
        const otherCourseId = await createCourse();
        await saveNewLesson(connection, { courseId: otherCourseId, title: "Elsewhere", position: 1 });

        // Act
        const lessons = await listLessonSummariesByCourse(connection, courseId);

        // Assert
        expect(lessons).toEqual([]);
    });
});
