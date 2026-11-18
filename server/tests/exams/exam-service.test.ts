import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Pool } from "mysql2/promise";
import {
    importExamFromCsv,
    changeExamPassThreshold,
} from "../../src/exams/exam-service";
import {
    createExam,
    findExamById,
    updateExamPassThreshold,
} from "../../src/exams/exam-repository";
import { findLessonById } from "../../src/lessons/lesson-repository";
import {
    ExamLessonNotFoundError,
    ExamNotFoundError,
} from "../../src/exams/exam-error";
import { ErrorCode } from "../../src/errors/error-code";

// fake versions of the functions that talk to the database
vi.mock("../../src/exams/exam-repository", () => ({
    createExam: vi.fn(),
    findExamById: vi.fn(),
    updateExamPassThreshold: vi.fn(),
}));
vi.mock("../../src/lessons/lesson-repository", () => ({
    findLessonById: vi.fn(),
}));

describe("importExamFromCsv", () => {
    const fakePool = {} as Pool; // never really used: the repository is fake
    const SETTINGS = { lessonId: 12, title: "PHP basics", passThreshold: 70 };
    const LESSON = { id: 12, courseId: 3, title: "PHP", position: 1 };
    const CREATED_EXAM = {
        examId: 8,
        lessonId: 12,
        version: 1,
        passThreshold: 70,
    };
    const VALID_CSV =
        "question_number;question;choice;is_correct\n" +
        "1;What is PHP?;A programming language;true\n" +
        "1;What is PHP?;A database;false";

    beforeEach(() => {
        vi.clearAllMocks();
    });

    // ---------- the case where everything goes well ----------

    it("should save the exam and return it when the CSV is valid", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(LESSON);
        vi.mocked(createExam).mockResolvedValue(CREATED_EXAM);

        // Act
        const result = await importExamFromCsv(fakePool, SETTINGS, VALID_CSV);

        // Assert
        expect(result).toEqual(CREATED_EXAM);
        expect(createExam).toHaveBeenCalledWith(fakePool, {
            ...SETTINGS,
            questions: [
                {
                    prompt: "What is PHP?",
                    choices: [
                        { label: "A programming language", isCorrect: true },
                        { label: "A database", isCorrect: false },
                    ],
                },
            ],
        });
    });

    // ---------- the cases where something is wrong ----------

    it("should throw ValidationFailed and save nothing when the CSV is invalid", async () => {
        // Arrange: question 1 has only one choice
        const csv =
            "question_number;question;choice;is_correct\n" +
            "1;What is PHP?;A programming language;true";

        // Act & Assert
        await expect(
            importExamFromCsv(fakePool, SETTINGS, csv),
        ).rejects.toMatchObject({
            code: ErrorCode.ValidationFailed,
            details: [
                { line: 2, message: "question 1 needs at least 2 choices" },
            ],
        });
        expect(createExam).not.toHaveBeenCalled();
    });

    it("should throw ExamLessonNotFoundError and save nothing when the lesson does not exist", async () => {
        // Arrange
        vi.mocked(findLessonById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            importExamFromCsv(fakePool, SETTINGS, VALID_CSV),
        ).rejects.toBeInstanceOf(ExamLessonNotFoundError);
        expect(createExam).not.toHaveBeenCalled();
    });
});

describe("changeExamPassThreshold", () => {
    const fakePool = {} as Pool; // never really used: the repository is fake
    const EXAM = {
        examId: 8,
        lessonId: 12,
        version: 1,
        title: "PHP basics",
        passThreshold: 70,
    };

    beforeEach(() => {
        vi.clearAllMocks();
    });

    // ---------- the case where everything goes well ----------

    it("should save the new threshold and return the updated exam", async () => {
        // Arrange
        vi.mocked(findExamById).mockResolvedValue(EXAM);

        // Act
        const result = await changeExamPassThreshold(fakePool, 8, 85);

        // Assert
        expect(updateExamPassThreshold).toHaveBeenCalledWith(fakePool, 8, 85);
        expect(result).toEqual({ ...EXAM, passThreshold: 85 });
    });

    // ---------- the case where something is wrong ----------

    it("should throw ExamNotFoundError and save nothing when the exam does not exist", async () => {
        // Arrange
        vi.mocked(findExamById).mockResolvedValue(null);

        // Act & Assert
        await expect(
            changeExamPassThreshold(fakePool, 999, 85),
        ).rejects.toBeInstanceOf(ExamNotFoundError);
        expect(updateExamPassThreshold).not.toHaveBeenCalled();
    });
});
