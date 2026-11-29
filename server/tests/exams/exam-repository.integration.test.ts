import type {
    Pool,
    PoolConnection,
    ResultSetHeader,
    RowDataPacket,
} from "mysql2/promise";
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
    saveNewLesson,
    softDeleteLessonInDb,
} from "../../src/lessons/lesson-repository";
import {
    saveExamWithQuestions,
    findExamById,
    updateExamPassThreshold,
    findQuestionsByExamId,
    findLatestExamByLessonId,
    findExams,
    hasPassedLessonExam,
    saveExamAttempt,
} from "../../src/exams/exam-repository";
import { ExamLessonNotFoundError } from "../../src/exams/exam-error";
import type { NewExam } from "../../src/exams/exam-types";
import { randomUUID } from "crypto";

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
});

afterEach(async () => {
    await connection.rollback(); // undo everything the test did
    connection.release(); // give the connection back to the pool
});

// an exam needs a lesson, and a lesson needs a course
async function createLesson(): Promise<number> {
    const courseId = await saveNewCourse(connection, {
        title:  `Some random course ${randomUUID()}`,
        description: "trust me you'll learn something",
    });
    return saveNewLesson(connection, {
        courseId,
        title: "Definitely learn something",
        position: 1,
    });
}

function buildNewExam(lessonId: number): NewExam {
    return {
        lessonId,
        title: "PHP basics",
        passThreshold: 70,
        questions: [
            {
                prompt: "What is PHP?",
                choices: [
                    { label: "A programming language", isCorrect: true },
                    { label: "A database", isCorrect: false },
                ],
            },
            {
                prompt: "What is SQL?",
                choices: [
                    { label: "A query language", isCorrect: true },
                    { label: "An operating system", isCorrect: false },
                ],
            },
        ],
    };
}

describe("saveExamWithQuestions", () => {
    it("should save the exam with its questions and choices when the exam is valid", async () => {
        // Arrange
        const lessonId = await createLesson();
        const newExam = buildNewExam(lessonId);

        // Act
        const created = await saveExamWithQuestions(connection, newExam);

        const [examRows] = await connection.execute<RowDataPacket[]>(
            "SELECT lesson_id, version, title, pass_threshold FROM exams WHERE id = ?",
            [created.examId],
        );
        const [choiceRows] = await connection.execute<RowDataPacket[]>(
            "SELECT q.prompt, c.label, c.is_correct FROM questions q " +
                "JOIN choices c ON c.question_id = q.id " +
                "WHERE q.exam_id = ? ORDER BY q.id, c.id",
            [created.examId],
        );
        const savedChoices = choiceRows.map((row) => ({
            prompt: row.prompt,
            label: row.label,
            isCorrect: Boolean(row.is_correct), // MySQL stores booleans as 0 / 1
        }));

        // Assert
        expect(created).toEqual({
            examId: expect.any(Number),
            lessonId,
            version: 1,
            passThreshold: 70,
        });
        expect(examRows[0]).toMatchObject({
            lesson_id: lessonId,
            version: 1,
            title: "PHP basics",
            pass_threshold: 70,
        });
        expect(savedChoices).toEqual([
            {
                prompt: "What is PHP?",
                label: "A programming language",
                isCorrect: true,
            },
            { prompt: "What is PHP?", label: "A database", isCorrect: false },
            {
                prompt: "What is SQL?",
                label: "A query language",
                isCorrect: true,
            },
            {
                prompt: "What is SQL?",
                label: "An operating system",
                isCorrect: false,
            },
        ]);
    });

    it("should save version 2 when the lesson already has an exam", async () => {
        // Arrange
        const lessonId = await createLesson();
        await saveExamWithQuestions(connection, buildNewExam(lessonId));

        // Act
        const second = await saveExamWithQuestions(
            connection,
            buildNewExam(lessonId),
        );

        // Assert
        expect(second.version).toBe(2);
    });

    it("should throw ExamLessonNotFoundError when the lesson id is unknown", async () => {
        // Act & Assert
        await expect(
            saveExamWithQuestions(connection, buildNewExam(0)),
        ).rejects.toBeInstanceOf(ExamLessonNotFoundError);
    });
});

describe("findExamById", () => {
    it("should return the exam without its questions when it exists", async () => {
        // Arrange
        const lessonId = await createLesson();
        const created = await saveExamWithQuestions(
            connection,
            buildNewExam(lessonId),
        );

        // Act
        const exam = await findExamById(connection, created.examId);

        // Assert
        expect(exam).toEqual({
            examId: created.examId,
            lessonId,
            version: 1,
            maxScore: 2,
            title: "PHP basics",
            passThreshold: 70,
        });
    });

    it("should return null when the exam id is unknown", async () => {
        // Act
        const exam = await findExamById(connection, 0);

        // Assert
        expect(exam).toBeNull();
    });
});

describe("updateExamPassThreshold", () => {
    it("should change the threshold of this exam version only", async () => {
        // Arrange: two versions of the same lesson's exam, both at 70
        const lessonId = await createLesson();
        const first = await saveExamWithQuestions(
            connection,
            buildNewExam(lessonId),
        );
        const second = await saveExamWithQuestions(
            connection,
            buildNewExam(lessonId),
        );

        // Act
        await updateExamPassThreshold(connection, second.examId, 85);

        // Assert
        const updated = await findExamById(connection, second.examId);
        const untouched = await findExamById(connection, first.examId);
        expect(updated?.passThreshold).toBe(85);
        expect(untouched?.passThreshold).toBe(70);
    });
});

describe("findQuestionsByExamId", () => {
    it("should return the questions with their choices in import order", async () => {
        // Arrange
        const lessonId = await createLesson();
        const created = await saveExamWithQuestions(
            connection,
            buildNewExam(lessonId),
        );

        // Act
        const questions = await findQuestionsByExamId(
            connection,
            created.examId,
        );

        // Assert
        // the ids come from the database, so we only check that they are numbers
        expect(questions).toEqual([
            {
                questionId: expect.any(Number),
                prompt: "What is PHP?",
                choices: [
                    {
                        choiceId: expect.any(Number),
                        label: "A programming language",
                        isCorrect: true,
                    },
                    {
                        choiceId: expect.any(Number),
                        label: "A database",
                        isCorrect: false,
                    },
                ],
            },
            {
                questionId: expect.any(Number),
                prompt: "What is SQL?",
                choices: [
                    {
                        choiceId: expect.any(Number),
                        label: "A query language",
                        isCorrect: true,
                    },
                    {
                        choiceId: expect.any(Number),
                        label: "An operating system",
                        isCorrect: false,
                    },
                ],
            },
        ]);
    });

    it("should return an empty list when the exam id is unknown", async () => {
        // Act
        const questions = await findQuestionsByExamId(connection, 0);

        // Assert
        expect(questions).toEqual([]);
    });
});

describe("findLatestExamByLessonId", () => {
    it("should return the highest version when the lesson has several", async () => {
        // Arrange
        const lessonId = await createLesson();
        await saveExamWithQuestions(connection, buildNewExam(lessonId));
        const second = await saveExamWithQuestions(
            connection,
            buildNewExam(lessonId),
        );

        // Act
        const latest = await findLatestExamByLessonId(connection, lessonId);

        // Assert
        expect(latest?.examId).toBe(second.examId);
        expect(latest?.version).toBe(2);
    });

    it("should return null when the lesson has no exam", async () => {
        // Arrange
        const lessonId = await createLesson();

        // Act
        const latest = await findLatestExamByLessonId(connection, lessonId);

        // Assert
        expect(latest).toBeNull();
    });
});

describe("hasPassedLessonExam", () => {
    async function createStudent(): Promise<number> {
        const [result] = await connection.execute<ResultSetHeader>(
            "INSERT INTO users (lastname, firstname, email, password_hash, `role`) " +
                "VALUES (?, ?, ?, ?, ?)",
            ["Doe", "John", `john.${Date.now()}@mail.com`, "hash", "student"],
        );
        return result.insertId;
    }

    async function addAttempt(userId: number, examId: number, passed: boolean) {
        await connection.execute(
            "INSERT INTO exam_attempts (user_id, exam_id, score, passed) VALUES (?, ?, ?, ?)",
            [userId, examId, passed ? 90 : 10, passed],
        );
    }

    it("should return true when the student passed the exam", async () => {
        // Arrange
        const userId = await createStudent();
        const lessonId = await createLesson();
        const exam = await saveExamWithQuestions(
            connection,
            buildNewExam(lessonId),
        );
        await addAttempt(userId, exam.examId, true);

        // Act & Assert
        expect(await hasPassedLessonExam(connection, userId, lessonId)).toBe(
            true,
        );
    });

    it("should return false when the student only failed the exam", async () => {
        // Arrange
        const userId = await createStudent();
        const lessonId = await createLesson();
        const exam = await saveExamWithQuestions(
            connection,
            buildNewExam(lessonId),
        );
        await addAttempt(userId, exam.examId, false);

        // Act & Assert
        expect(await hasPassedLessonExam(connection, userId, lessonId)).toBe(
            false,
        );
    });

    it("should return true when the student passed an older version", async () => {
        // Arrange
        const userId = await createStudent();
        const lessonId = await createLesson();
        const first = await saveExamWithQuestions(
            connection,
            buildNewExam(lessonId),
        );
        await saveExamWithQuestions(connection, buildNewExam(lessonId));
        await addAttempt(userId, first.examId, true);

        // Act & Assert
        expect(await hasPassedLessonExam(connection, userId, lessonId)).toBe(
            true,
        );
    });
});

describe("saveExamAttempt", () => {
    async function createStudent(): Promise<number> {
        const [result] = await connection.execute<ResultSetHeader>(
            "INSERT INTO users (lastname, firstname, email, password_hash, `role`) " +
                "VALUES (?, ?, ?, ?, ?)",
            ["Doe", "Jane", `jane.${Date.now()}@mail.com`, "hash", "student"],
        );
        return result.insertId;
    }

    it("should save the attempt with its score and result", async () => {
        // Arrange
        const userId = await createStudent();
        const lessonId = await createLesson();
        const exam = await saveExamWithQuestions(
            connection,
            buildNewExam(lessonId),
        );

        // Act
        const attemptId = await saveExamAttempt(connection, {
            userId,
            examId: exam.examId,
            score: 750,
            passed: true,
        });

        // Assert
        const [rows] = await connection.execute<RowDataPacket[]>(
            "SELECT user_id, exam_id, score, passed, submitted_at FROM exam_attempts WHERE id = ?",
            [attemptId],
        );
        expect(rows[0]).toMatchObject({
            user_id: userId,
            exam_id: exam.examId,
            score: 750,
        });
        expect(Boolean(rows[0].passed)).toBe(true); // MySQL stores booleans as 0 / 1
        expect(rows[0].submitted_at).toBeInstanceOf(Date);
    });

    it("should make the lesson count as passed once a passed attempt is saved", async () => {
        // Arrange
        const userId = await createStudent();
        const lessonId = await createLesson();
        const exam = await saveExamWithQuestions(
            connection,
            buildNewExam(lessonId),
        );

        // Act
        await saveExamAttempt(connection, {
            userId,
            examId: exam.examId,
            score: 900,
            passed: true,
        });

        // Assert: the next lesson's exam gets unlocked through this function
        expect(await hasPassedLessonExam(connection, userId, lessonId)).toBe(
            true,
        );
    });
});

describe("findExams", () => {
    it("should return every version of the lesson, newest first, with the current one flagged", async () => {
        // Arrange
        const lessonId = await createLesson();
        const first = await saveExamWithQuestions(connection, buildNewExam(lessonId));
        const second = await saveExamWithQuestions(connection, buildNewExam(lessonId));

        // Act
        const exams = await findExams(connection, lessonId);

        // Assert
        expect(exams.map((exam) => exam.examId)).toEqual([
            second.examId,
            first.examId,
        ]);
        expect(exams[0]).toMatchObject({
            lessonId,
            version: 2,
            title: "PHP basics",
            passThreshold: 70,
            lessonTitle: "Definitely learn something",
            questionCount: 2,
            isCurrent: true,
        });
        expect(exams[0].createdAt).toBeInstanceOf(Date);
        expect(exams[1].isCurrent).toBe(false);
    });

    it("should return an empty list when the lesson has no exam", async () => {
        // Arrange
        const lessonId = await createLesson();

        // Act & Assert
        expect(await findExams(connection, lessonId)).toEqual([]);
    });

    it("should include the exams of every lesson when no lessonId is given", async () => {
        // Arrange
        const lessonA = await createLesson();
        const lessonB = await createLesson();
        const examA = await saveExamWithQuestions(connection, buildNewExam(lessonA));
        const examB = await saveExamWithQuestions(connection, buildNewExam(lessonB));

        // Act
        const exams = await findExams(connection, null);

        // Assert (the database may hold other exams: we only look for ours)
        const ids = exams.map((exam) => exam.examId);
        expect(ids).toContain(examA.examId);
        expect(ids).toContain(examB.examId);
    });

    it("should leave out the exams of an archived lesson", async () => {
        // Arrange
        const lessonId = await createLesson();
        const exam = await saveExamWithQuestions(connection, buildNewExam(lessonId));
        await softDeleteLessonInDb(connection, lessonId);

        // Act
        const exams = await findExams(connection, null);

        // Assert
        expect(exams.map((item) => item.examId)).not.toContain(exam.examId);
    });
});
