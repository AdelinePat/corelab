import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "mysql2/promise";
import { changeExamPassThreshold } from "../../src/exams/exam-service";
import {
    findExamById,
    updateExamPassThreshold,
} from "../../src/exams/exam-repository";
import {
    ExamNotFoundError,
    InvalidPassThresholdError,
} from "../../src/exams/exam-error";
import type { ExamSummary } from "../../src/exams/exam-types";

// only the two functions used here are fake, the rest of the repository stays real (and unused)
vi.mock("../../src/exams/exam-repository", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../src/exams/exam-repository")>()),
    findExamById: vi.fn(),
    updateExamPassThreshold: vi.fn(),
}));

const pool = {} as Pool;

// an exam of 5 questions = 5 points
const EXAM: ExamSummary = {
    examId: 9,
    lessonId: 4,
    version: 1,
    title: "PHP MCQ",
    passThreshold: 3,
    maxScore: 5,
};

beforeEach(() => {
    vi.resetAllMocks();
});

describe("changeExamPassThreshold: the threshold cannot be above the points of the exam", () => {
    it("should save a threshold equal to the number of points (all questions right)", async () => {
        // Arrange
        vi.mocked(findExamById).mockResolvedValue(EXAM);

        // Act
        const result = await changeExamPassThreshold(pool, 9, 5);

        // Assert
        expect(updateExamPassThreshold).toHaveBeenCalledWith(pool, 9, 5);
        expect(result).toEqual({ ...EXAM, passThreshold: 5 });
    });

    it("should save a threshold of 0 (the exam never blocks)", async () => {
        // Arrange
        vi.mocked(findExamById).mockResolvedValue(EXAM);

        // Act
        await changeExamPassThreshold(pool, 9, 0);

        // Assert
        expect(updateExamPassThreshold).toHaveBeenCalledWith(pool, 9, 0);
    });

    it("should throw InvalidPassThresholdError and save nothing when the threshold is above the points", async () => {
        // Arrange: 8 points asked on a 5 question exam = nobody could ever pass
        vi.mocked(findExamById).mockResolvedValue(EXAM);

        // Act & Assert
        await expect(changeExamPassThreshold(pool, 9, 8)).rejects.toBeInstanceOf(
            InvalidPassThresholdError,
        );
        expect(updateExamPassThreshold).not.toHaveBeenCalled();
    });

    it("should still throw ExamNotFoundError first when the exam does not exist", async () => {
        // Arrange
        vi.mocked(findExamById).mockResolvedValue(null);

        // Act & Assert
        await expect(changeExamPassThreshold(pool, 9, 8)).rejects.toBeInstanceOf(
            ExamNotFoundError,
        );
        expect(updateExamPassThreshold).not.toHaveBeenCalled();
    });
});
