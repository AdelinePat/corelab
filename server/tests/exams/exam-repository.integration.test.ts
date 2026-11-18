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
import { saveNewCourse } from "../../src/courses/course-repository";
import { saveNewLesson } from "../../src/lessons/lesson-repository";
import {
    saveExamWithQuestions,
    findExamById,
    updateExamPassThreshold,
} from "../../src/exams/exam-repository";
import { ExamLessonNotFoundError } from "../../src/exams/exam-error";
import type { NewExam } from "../../src/exams/exam-types";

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
        title: "Some random course",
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
