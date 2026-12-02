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
import { saveNewCourse } from "../../src/courses/course-repository";
import { saveNewLesson, softDeleteLessonInDb } from "../../src/lessons/lesson-repository";
import { createUser } from "../../src/users/user-repository";
import { Role } from "../../src/users/user-types";
import {
    findQuestionsByExamId,
    saveAttemptAnswers,
    saveExamAttempt,
    saveExamWithQuestions,
} from "../../src/exams/exam-repository";
import {
    findAttemptChoiceIds,
    findExamAttemptLines,
    findExamAttemptRow,
} from "../../src/exams/exam-history-repository";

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

const NO_FILTER = { courseId: null, lessonId: null };

async function createStudent(): Promise<number> {
    return createUser(connection, {
        lastname: "Lovelace",
        firstname: "Ada",
        email: `${randomUUID()}@test.local`,
        role: Role.Student,
        passwordHash: "not-a-real-hash",
    });
}

async function createCourse(title = "Course"): Promise<number> {
    return saveNewCourse(connection, { title: `${title} ${randomUUID()}`, description: null });
}

// a lesson with a 2-question exam. Returns the lesson and exam ids
async function createLessonWithExam(courseId: number, position: number) {
    const lessonId = await saveNewLesson(connection, {
        courseId,
        title: `Lesson ${position} ${randomUUID()}`,
        position,
    });
    const { examId } = await saveExamWithQuestions(connection, {
        lessonId,
        title: "MCQ",
        passThreshold: 2,
        questions: [
            {
                prompt: "Q1",
                choices: [
                    { label: "right", isCorrect: true },
                    { label: "wrong", isCorrect: false },
                ],
            },
            {
                prompt: "Q2",
                choices: [
                    { label: "right", isCorrect: true },
                    { label: "wrong", isCorrect: false },
                ],
            },
        ],
    });
    return { lessonId, examId };
}

async function attempt(userId: number, examId: number, score: number, submittedAt: string) {
    const attemptId = await saveExamAttempt(connection, { userId, examId, score, passed: score >= 2 });
    await connection.execute("UPDATE exam_attempts SET submitted_at = ? WHERE id = ?", [
        new Date(submittedAt),
        attemptId,
    ]);
    return attemptId;
}

describe("saveAttemptAnswers and findAttemptChoiceIds", () => {
    it("should save the ticked choices of an attempt", async () => {
        // Arrange
        const userId = await createStudent();
        const { examId } = await createLessonWithExam(await createCourse(), 1);
        const [q1, q2] = await findQuestionsByExamId(connection, examId);
        const attemptId = await attempt(userId, examId, 1, "2030-01-01T10:00:00Z");

        // Act
        await saveAttemptAnswers(connection, attemptId, [q1.choices[0].choiceId, q2.choices[1].choiceId]);

        // Assert
        expect(await findAttemptChoiceIds(connection, attemptId)).toEqual(
            new Set([q1.choices[0].choiceId, q2.choices[1].choiceId]),
        );
    });

    it("should save nothing (and not fail) when nothing was ticked", async () => {
        // Arrange
        const userId = await createStudent();
        const { examId } = await createLessonWithExam(await createCourse(), 1);
        const attemptId = await attempt(userId, examId, 0, "2030-01-01T10:00:00Z");

        // Act
        await saveAttemptAnswers(connection, attemptId, []);

        // Assert
        expect((await findAttemptChoiceIds(connection, attemptId)).size).toBe(0);
    });
});

describe("findExamAttemptLines", () => {
    it("should return the attempts sorted by course, lesson position, then newest first", async () => {
        // Arrange
        const userId = await createStudent();
        const courseId = await createCourse();
        const second = await createLessonWithExam(courseId, 2);
        const first = await createLessonWithExam(courseId, 1);
        const old = await attempt(userId, first.examId, 1, "2030-01-01T10:00:00Z");
        const recent = await attempt(userId, first.examId, 2, "2030-01-03T10:00:00Z");
        const other = await attempt(userId, second.examId, 0.5, "2030-01-02T10:00:00Z");

        // Act
        const lines = await findExamAttemptLines(connection, userId, NO_FILTER);

        // Assert
        expect(lines.map((line) => line.attempt.id)).toEqual([recent, old, other]);
        expect(lines[0]).toMatchObject({
            course: { id: courseId },
            lesson: { id: first.lessonId, position: 1 },
            attempt: {
                id: recent,
                examId: first.examId,
                examVersion: 1,
                userId,
                score: 2,
                maxScore: 2,
                passed: true,
                submittedAt: new Date("2030-01-03T10:00:00Z"),
            },
        });
        expect(lines[2].attempt.score).toBe(0.5); // decimal kept
    });

    it("should only return the attempts of this student", async () => {
        // Arrange
        const me = await createStudent();
        const other = await createStudent();
        const { examId } = await createLessonWithExam(await createCourse(), 1);
        await attempt(other, examId, 2, "2030-01-01T10:00:00Z");

        // Act & Assert
        expect(await findExamAttemptLines(connection, me, NO_FILTER)).toEqual([]);
    });

    it("should filter by course and by lesson", async () => {
        // Arrange
        const userId = await createStudent();
        const courseA = await createCourse("A");
        const courseB = await createCourse("B");
        const a1 = await createLessonWithExam(courseA, 1);
        const a2 = await createLessonWithExam(courseA, 2);
        const b1 = await createLessonWithExam(courseB, 1);
        const inA1 = await attempt(userId, a1.examId, 2, "2030-01-01T10:00:00Z");
        const inA2 = await attempt(userId, a2.examId, 2, "2030-01-01T10:00:00Z");
        await attempt(userId, b1.examId, 2, "2030-01-01T10:00:00Z");

        // Act
        const byCourse = await findExamAttemptLines(connection, userId, { courseId: courseA, lessonId: null });
        const byLesson = await findExamAttemptLines(connection, userId, { courseId: null, lessonId: a1.lessonId });

        // Assert
        expect(byCourse.map((line) => line.attempt.id)).toEqual([inA1, inA2]);
        expect(byLesson.map((line) => line.attempt.id)).toEqual([inA1]);
    });

    it("should keep the attempts of an archived lesson: a history does not disappear", async () => {
        // Arrange
        const userId = await createStudent();
        const { lessonId, examId } = await createLessonWithExam(await createCourse(), 1);
        const attemptId = await attempt(userId, examId, 2, "2030-01-01T10:00:00Z");
        await softDeleteLessonInDb(connection, lessonId);

        // Act
        const lines = await findExamAttemptLines(connection, userId, NO_FILTER);

        // Assert
        expect(lines.map((line) => line.attempt.id)).toEqual([attemptId]);
    });
});

describe("findExamAttemptRow", () => {
    it("should return the attempt with its exam, lesson and course", async () => {
        // Arrange
        const userId = await createStudent();
        const courseId = await createCourse();
        const { lessonId, examId } = await createLessonWithExam(courseId, 1);
        const attemptId = await attempt(userId, examId, 1, "2030-01-01T10:00:00Z");

        // Act
        const row = await findExamAttemptRow(connection, attemptId);

        // Assert
        expect(row).toMatchObject({
            attempt_id: attemptId,
            user_id: userId,
            exam_id: examId,
            exam_title: "MCQ",
            pass_threshold: 2,
            max_score: 2,
            lesson_id: lessonId,
            course_id: courseId,
        });
    });

    it("should return null for an unknown attempt", async () => {
        expect(await findExamAttemptRow(connection, 999_999_999)).toBeNull();
    });
});
