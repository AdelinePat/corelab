import type { Pool, PoolConnection, ResultSetHeader } from "mysql2/promise";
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
import { saveNewClass } from "../../src/classes/class-repository";
import { addMembersToClass } from "../../src/classes/class-member-repository";
import { saveNewCourse } from "../../src/courses/course-repository";
import { saveNewLesson } from "../../src/lessons/lesson-repository";
import {
    assignCoursesToClassInDb,
    upsertLessonRelease,
} from "../../src/courses/class-course-repository";
import {
    findLessonProgress,
    findStudentCourseCounts,
} from "../../src/progress/progress-repository";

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

// ---------------------------------------------------------------------
// builders: everything is created inside the transaction of the test
// ---------------------------------------------------------------------

async function createStudent(lastname = "Lovelace", firstname = "Ada") {
    return await createUser(connection, {
        lastname,
        firstname,
        email: `${randomUUID()}@test.local`,
        role: Role.Student,
        passwordHash: "not-a-real-hash",
    });
}

async function createClassWith(...userIds: number[]): Promise<number> {
    const classId = await saveNewClass(connection, {
        name: `class ${randomUUID()}`,
    });
    await addMembersToClass(connection, classId, new Set(userIds));
    return classId;
}

async function createCourse(title = `Any course title ${randomUUID()}`): Promise<number> {
    return await saveNewCourse(connection, { title, description: null });
}

async function createLesson(
    courseId: number,
    title = `lesson ${randomUUID()}`,
): Promise<number> {
    return await saveNewLesson(connection, {
        courseId,
        title,
        position: positionCounter++,
    });
}

async function addExam(lessonId: number, version = 1): Promise<number> {
    const [result] = await connection.execute<ResultSetHeader>(
        "INSERT INTO exams (lesson_id, version, title, pass_threshold, max_score) VALUES (?, ?, 'exam', 50, 100)",
        [lessonId, version],
    );
    return result.insertId;
}

async function addAttempt(
    userId: number,
    examId: number,
    score: number,
    passed: boolean,
    submittedAt = new Date("2030-01-01T10:00:00Z"),
): Promise<number> {
    const [result] = await connection.execute<ResultSetHeader>(
        "INSERT INTO exam_attempts (user_id, exam_id, score, passed, submitted_at) VALUES (?, ?, ?, ?, ?)",
        [userId, examId, score, passed, submittedAt],
    );
    return result.insertId;
}

// a lesson with an exam (version 1), the most common setup
async function createLessonWithExam(courseId: number) {
    const lessonId = await createLesson(courseId);
    const examId = await addExam(lessonId);
    return { lessonId, examId };
}

async function markAsRead(
    userId: number,
    lessonId: number,
    readAt = new Date("2030-01-05T10:00:00Z"),
) {
    await connection.execute(
        "INSERT INTO lesson_reads (user_id, lesson_id, read_at) VALUES (?, ?, ?)",
        [userId, lessonId, readAt],
    );
}

async function archive(table: "lessons" | "courses" | "users", id: number) {
    await connection.execute(
        `UPDATE ${table} SET deleted_at = NOW() WHERE id = ?`,
        [id],
    );
}

// ---------------------------------------------------------------------

describe("findStudentCourseCounts", () => {
    it("should count passed and total lessons of a course for a student", async () => {
        // Arrange
        const userId = await createStudent("Lovelace", "Ada");
        const classId = await createClassWith(userId);
        const courseId = await createCourse("Algebra");
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const lesson1 = await createLessonWithExam(courseId);
        await createLessonWithExam(courseId);
        await addAttempt(userId, lesson1.examId, 80, true);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts).toEqual([
            {
                userId,
                firstname: "Ada",
                lastname: "Lovelace",
                courseId,
                courseTitle: "Algebra",
                passed: 1,
                total: 2,
            },
        ]);
    });

    it("should count the lessons without exam too, passed once marked as read", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        await createLessonWithExam(courseId); // not passed
        const read = await createLesson(courseId); // no exam, read
        await createLesson(courseId); // no exam, not read
        await markAsRead(userId, read);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts).toHaveLength(1);
        expect(counts[0]).toMatchObject({ passed: 1, total: 3 });
    });

    it("should not count a read when the lesson has an exam: only the exam counts", async () => {
        // Arrange: read before an exam was added to the lesson
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const { lessonId } = await createLessonWithExam(courseId);
        await markAsRead(userId, lessonId);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts[0]).toMatchObject({ passed: 0, total: 1 });
    });

    it("should count the reads of each student separately", async () => {
        // Arrange
        const me = await createStudent("A", "Me");
        const other = await createStudent("B", "Other");
        const classId = await createClassWith(me, other);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const lessonId = await createLesson(courseId);
        await markAsRead(other, lessonId);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert: ordered by lastname, A then B
        expect(counts.map((c) => [c.userId, c.passed])).toEqual([
            [me, 0],
            [other, 1],
        ]);
    });

    it("should not count an archived lesson, even when the student passed it", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        await createLessonWithExam(courseId);
        const archived = await createLessonWithExam(courseId);
        await addAttempt(userId, archived.examId, 90, true);
        await archive("lessons", archived.lessonId);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts[0].total).toBe(1);
        expect(counts[0].passed).toBe(0);
    });

    it("should count a lesson as passed when only an older version of its exam was passed", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const lessonId = await createLesson(courseId);
        const examV1 = await addExam(lessonId, 1);
        await addExam(lessonId, 2); // the current version, never attempted
        await addAttempt(userId, examV1, 70, true);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts[0].passed).toBe(1);
        expect(counts[0].total).toBe(1);
    });

    it("should count 6 passed out of 10 when 2 of the 6 were passed on a previous version", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const lessons = [];
        for (let i = 0; i < 10; i++) {
            lessons.push(await createLessonWithExam(courseId));
        }
        // lessons 3 and 4 got a new exam version after being passed
        for (const index of [2, 3]) {
            await addExam(lessons[index].lessonId, 2);
        }
        for (const index of [0, 1, 2, 3, 4, 5]) {
            await addAttempt(userId, lessons[index].examId, 80, true);
        }

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts[0].passed).toBe(6);
        expect(counts[0].total).toBe(10);
    });

    it("should count a lesson once even when several attempts are passed", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const lessonId = await createLesson(courseId);
        const examV1 = await addExam(lessonId, 1);
        const examV2 = await addExam(lessonId, 2);
        await addAttempt(userId, examV1, 80, true);
        await addAttempt(userId, examV1, 90, true);
        await addAttempt(userId, examV2, 85, true);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts[0].passed).toBe(1);
        expect(counts[0].total).toBe(1);
    });

    it("should not count failed attempts", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const { examId } = await createLessonWithExam(courseId);
        await addAttempt(userId, examId, 10, false);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts[0].passed).toBe(0);
        expect(counts[0].total).toBe(1);
    });

    it("should count the attempts of each student separately", async () => {
        // Arrange
        const ada = await createStudent("Lovelace", "Ada");
        const alan = await createStudent("Turing", "Alan");
        const classId = await createClassWith(ada, alan);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const lesson1 = await createLessonWithExam(courseId);
        const lesson2 = await createLessonWithExam(courseId);
        await addAttempt(ada, lesson1.examId, 80, true);
        await addAttempt(ada, lesson2.examId, 80, true);
        await addAttempt(alan, lesson1.examId, 80, true);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert (ordered by lastname: Lovelace, Turing)
        expect(counts.map((c) => [c.userId, c.passed, c.total])).toEqual([
            [ada, 2, 2],
            [alan, 1, 2],
        ]);
    });

    it("should count a lesson that is not released yet in the total", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const released = await createLessonWithExam(courseId);
        const locked = await createLessonWithExam(courseId);
        await addAttempt(userId, released.examId, 80, true);
        await upsertLessonRelease(
            connection,
            classId,
            locked.lessonId,
            new Date("2099-01-01T00:00:00Z"),
        );

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts[0].passed).toBe(1);
        expect(counts[0].total).toBe(2);
    });

    it("should still list a course without lessons with 0 out of 0, and count a lesson without exam", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const emptyCourse = await createCourse("Empty");
        const noExamCourse = await createCourse("No exam");
        await createLesson(noExamCourse); // a lesson, but no exam: counted, not read
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([emptyCourse, noExamCourse]),
        );

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts.map((c) => [c.courseId, c.passed, c.total])).toEqual([
            [emptyCourse, 0, 0],
            [noExamCourse, 0, 1],
        ]);
    });

    it("should list the courses ordered by id, one line per course", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const course1 = await createCourse("First");
        const course2 = await createCourse("Second");
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([course2, course1]),
        );
        await createLessonWithExam(course1);
        await createLessonWithExam(course2);
        await createLessonWithExam(course2);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts.map((c) => [c.courseId, c.total])).toEqual([
            [course1, 1],
            [course2, 2],
        ]);
    });

    it("should not list an archived course nor a course of another class", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const otherClassId = await createClassWith();
        const activeCourse = await createCourse("Active");
        const archivedCourse = await createCourse("Archived");
        const otherClassCourse = await createCourse("Other class");
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([activeCourse, archivedCourse]),
        );
        await assignCoursesToClassInDb(
            connection,
            otherClassId,
            new Set([otherClassCourse]),
        );
        await archive("courses", archivedCourse);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts.map((c) => c.courseId)).toEqual([activeCourse]);
    });

    it("should list a student of a class without course with a null course", async () => {
        // Arrange
        const userId = await createStudent("Lovelace", "Ada");
        const classId = await createClassWith(userId);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts).toEqual([
            {
                userId,
                firstname: "Ada",
                lastname: "Lovelace",
                courseId: null,
                courseTitle: null,
                passed: 0,
                total: 0,
            },
        ]);
    });

    it("should list a student once, with a null course, when the only course of the class is archived", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const archivedCourse = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([archivedCourse]),
        );
        await archive("courses", archivedCourse);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts).toHaveLength(1);
        expect(counts[0].userId).toBe(userId);
        expect(counts[0].courseId).toBeNull();
    });

    it("should not list an archived student", async () => {
        // Arrange
        const active = await createStudent("Active", "Ada");
        const archived = await createStudent("Archived", "Alan");
        const classId = await createClassWith(active, archived);
        await archive("users", archived);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts.map((c) => c.userId)).toEqual([active]);
    });

    it("should only return the asked student when a user id is given", async () => {
        // Arrange
        const ada = await createStudent("Lovelace", "Ada");
        const alan = await createStudent("Turing", "Alan");
        const classId = await createClassWith(ada, alan);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        await createLessonWithExam(courseId);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, alan);

        // Assert
        expect(counts.map((c) => c.userId)).toEqual([alan]);
    });

    it("should not return the students of another class", async () => {
        // Arrange
        const mine = await createStudent();
        const theirs = await createStudent();
        const classId = await createClassWith(mine);
        await createClassWith(theirs);

        // Act
        const counts = await findStudentCourseCounts(connection, classId, null);

        // Assert
        expect(counts.map((c) => c.userId)).toEqual([mine]);
    });

    it("should return nothing for an unknown class, or a student who is not in that class", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith();

        // Act & Assert
        expect(
            await findStudentCourseCounts(connection, INEXISTANT_ID, null),
        ).toEqual([]);
        expect(
            await findStudentCourseCounts(connection, classId, userId),
        ).toEqual([]);
    });
});

describe("findLessonProgress", () => {
    it("should give no attempt data for a lesson the student never tried", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const lessonId = await createLesson(courseId, "Lesson one");
        const examId = await addExam(lessonId);
        expect(examId).toBeGreaterThan(0);

        // Act
        const lines = await findLessonProgress(
            connection,
            userId,
            classId,
            courseId,
        );

        // Assert
        expect(lines).toHaveLength(1);
        expect(lines[0].courseId).toBe(courseId);
        expect(lines[0].lesson).toEqual({
            lessonId,
            title: "Lesson one",
            position: expect.any(Number),
            hasExam: true,
            passed: false,
            readAt: null,
            maxScore: 100, // addExam: max_score 100
            attemptCount: 0,
            bestScore: null,
            latestAttempt: null,
        });
    });

    it("should give passed, attempt count, best score and latest attempt", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const { lessonId, examId } = await createLessonWithExam(courseId);
        await addAttempt(
            userId,
            examId,
            40,
            false,
            new Date("2030-01-01T10:00:00Z"),
        );
        await addAttempt(
            userId,
            examId,
            80,
            true,
            new Date("2030-01-02T10:00:00Z"),
        );
        await addAttempt(
            userId,
            examId,
            60,
            false,
            new Date("2030-01-03T10:00:00Z"),
        );

        // Act
        const lines = await findLessonProgress(
            connection,
            userId,
            classId,
            courseId,
        );

        // Assert: passed once, then failed the last try
        expect(lines[0].lesson).toMatchObject({
            lessonId,
            passed: true,
            attemptCount: 3,
            bestScore: 80,
            latestAttempt: {
                score: 60,
                passed: false,
                submittedAt: new Date("2030-01-03T10:00:00Z"),
            },
        });
    });

    it("should gather the attempts of every version of the exam", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const lessonId = await createLesson(courseId);
        const examV1 = await addExam(lessonId, 1);
        const examV2 = await addExam(lessonId, 2);
        await addAttempt(
            userId,
            examV1,
            90,
            true,
            new Date("2030-01-01T10:00:00Z"),
        );
        await addAttempt(
            userId,
            examV2,
            30,
            false,
            new Date("2030-02-01T10:00:00Z"),
        );

        // Act
        const lines = await findLessonProgress(
            connection,
            userId,
            classId,
            courseId,
        );

        // Assert: passed on v1 stays passed, the latest attempt is the one on v2
        expect(lines[0].lesson).toMatchObject({
            passed: true,
            attemptCount: 2,
            bestScore: 90,
            latestAttempt: { score: 30, passed: false },
        });
    });

    it("should pick the latest attempt by date, not by id", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const { examId } = await createLessonWithExam(courseId);
        await addAttempt(
            userId,
            examId,
            70,
            true,
            new Date("2030-05-01T10:00:00Z"),
        ); // inserted first, the most recent
        await addAttempt(
            userId,
            examId,
            20,
            false,
            new Date("2030-01-01T10:00:00Z"),
        ); // inserted last, the oldest

        // Act
        const lines = await findLessonProgress(
            connection,
            userId,
            classId,
            courseId,
        );

        // Assert
        expect(lines[0].lesson.latestAttempt).toEqual({
            score: 70,
            passed: true,
            submittedAt: new Date("2030-05-01T10:00:00Z"),
        });
    });

    it("should pick the highest attempt id when two attempts share the same date", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const { examId } = await createLessonWithExam(courseId);
        const sameDate = new Date("2030-01-01T10:00:00Z");
        await addAttempt(userId, examId, 10, false, sameDate);
        await addAttempt(userId, examId, 55, true, sameDate);

        // Act
        const lines = await findLessonProgress(
            connection,
            userId,
            classId,
            courseId,
        );

        // Assert
        expect(lines[0].lesson.latestAttempt).toMatchObject({
            score: 55,
            passed: true,
        });
    });

    it("should ignore the attempts of other students", async () => {
        // Arrange
        const me = await createStudent();
        const other = await createStudent();
        const classId = await createClassWith(me, other);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const { examId } = await createLessonWithExam(courseId);
        await addAttempt(other, examId, 100, true);

        // Act
        const lines = await findLessonProgress(
            connection,
            me,
            classId,
            courseId,
        );

        // Assert
        expect(lines[0].lesson).toMatchObject({
            passed: false,
            attemptCount: 0,
            bestScore: null,
            latestAttempt: null,
        });
    });

    it("should skip archived lessons, keep lessons without exam, and order by position", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const first = await createLessonWithExam(courseId);
        const noExam = await createLesson(courseId); // no exam: listed too
        const archived = await createLessonWithExam(courseId);
        await archive("lessons", archived.lessonId);
        const last = await createLessonWithExam(courseId);

        // Act
        const lines = await findLessonProgress(
            connection,
            userId,
            classId,
            courseId,
        );

        // Assert
        expect(lines.map((line) => line.lesson.lessonId)).toEqual([
            first.lessonId,
            noExam,
            last.lessonId,
        ]);
    });

    it("should return only the asked course, or every course of the class when the course id is null", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const course1 = await createCourse();
        const course2 = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([course1, course2]),
        );
        const lesson1 = await createLessonWithExam(course1);
        const lesson2 = await createLessonWithExam(course2);

        // Act
        const onlyCourse2 = await findLessonProgress(
            connection,
            userId,
            classId,
            course2,
        );
        const everyCourse = await findLessonProgress(
            connection,
            userId,
            classId,
            null,
        );

        // Assert
        expect(onlyCourse2.map((l) => [l.courseId, l.lesson.lessonId])).toEqual(
            [[course2, lesson2.lessonId]],
        );
        expect(everyCourse.map((l) => [l.courseId, l.lesson.lessonId])).toEqual(
            [
                [course1, lesson1.lessonId],
                [course2, lesson2.lessonId],
            ],
        );
    });

    it("should not return the lessons of a course that is archived or not assigned to the class", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const archivedCourse = await createCourse();
        const notAssignedCourse = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([archivedCourse]),
        );
        await createLessonWithExam(archivedCourse);
        await createLessonWithExam(notAssignedCourse);
        await archive("courses", archivedCourse);

        // Act
        const lines = await findLessonProgress(
            connection,
            userId,
            classId,
            null,
        );

        // Assert
        expect(lines).toEqual([]);
    });

    it("should not depend on the release dates", async () => {
        // Arrange
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const { lessonId, examId } = await createLessonWithExam(courseId);
        await addAttempt(userId, examId, 80, true);
        await upsertLessonRelease(
            connection,
            classId,
            lessonId,
            new Date("2099-01-01T00:00:00Z"),
        );

        // Act
        const lines = await findLessonProgress(
            connection,
            userId,
            classId,
            courseId,
        );

        // Assert: passed, even though the lesson is locked now
        expect(lines).toHaveLength(1);
        expect(lines[0].lesson.passed).toBe(true);
    });

    it("should return nothing for an unknown class", async () => {
        // Arrange
        const userId = await createStudent();

        // Act
        const lines = await findLessonProgress(
            connection,
            userId,
            INEXISTANT_ID,
            null,
        );

        // Assert
        expect(lines).toEqual([]);
    });
});

describe("findLessonProgress and mark as read", () => {
    async function setup() {
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        return { userId, classId, courseId };
    }

    it("should give a lesson without exam, not read yet, as not passed", async () => {
        // Arrange
        const { userId, classId, courseId } = await setup();
        const lessonId = await createLesson(courseId, "Reading only");

        // Act
        const lines = await findLessonProgress(connection, userId, classId, courseId);

        // Assert
        expect(lines[0].lesson).toEqual({
            lessonId,
            title: "Reading only",
            position: expect.any(Number),
            hasExam: false,
            passed: false,
            readAt: null,
            maxScore: null,
            attemptCount: 0,
            bestScore: null,
            latestAttempt: null,
        });
    });

    it("should give a lesson without exam marked as read as passed, with the read date", async () => {
        // Arrange
        const { userId, classId, courseId } = await setup();
        const lessonId = await createLesson(courseId);
        await markAsRead(userId, lessonId, new Date("2030-01-05T10:00:00Z"));

        // Act
        const lines = await findLessonProgress(connection, userId, classId, courseId);

        // Assert
        expect(lines[0].lesson).toMatchObject({
            hasExam: false,
            passed: true,
            readAt: new Date("2030-01-05T10:00:00Z"),
        });
    });

    it("should ignore a read on a lesson that has an exam", async () => {
        // Arrange
        const { userId, classId, courseId } = await setup();
        const { lessonId } = await createLessonWithExam(courseId);
        await markAsRead(userId, lessonId);

        // Act
        const lines = await findLessonProgress(connection, userId, classId, courseId);

        // Assert
        expect(lines[0].lesson).toMatchObject({ hasExam: true, passed: false, readAt: null });
    });

    it("should ignore the reads of other students", async () => {
        // Arrange
        const { userId, classId, courseId } = await setup();
        const other = await createStudent();
        const lessonId = await createLesson(courseId);
        await markAsRead(other, lessonId);

        // Act
        const lines = await findLessonProgress(connection, userId, classId, courseId);

        // Assert
        expect(lines[0].lesson).toMatchObject({ passed: false, readAt: null });
    });
});

describe("findLessonProgress maxScore", () => {
    it("should give the points of the current version of the exam", async () => {
        // Arrange: v1 has 100 points, v2 (current) has 5
        const userId = await createStudent();
        const classId = await createClassWith(userId);
        const courseId = await createCourse();
        await assignCoursesToClassInDb(
            connection,
            classId,
            new Set([courseId]),
        );
        const lessonId = await createLesson(courseId);
        await addExam(lessonId, 1);
        await connection.execute(
            "INSERT INTO exams (lesson_id, version, title, pass_threshold, max_score) VALUES (?, 2, 'exam', 3, 5)",
            [lessonId],
        );

        // Act
        const lines = await findLessonProgress(connection, userId, classId, courseId);

        // Assert
        expect(lines[0].lesson.maxScore).toBe(5);
    });
});
