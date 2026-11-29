import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Pool } from "mysql2/promise";
import { isLessonUnlockedForStudent } from "../../src/lessons/lesson-unlock";
import { findPreviousLessonId } from "../../src/lessons/lesson-repository";
import {
    findLatestExamByLessonId,
    hasPassedLessonExam,
} from "../../src/exams/exam-repository";

// fake versions of the functions that talk to the database
vi.mock("../../src/lessons/lesson-repository", () => ({
    findPreviousLessonId: vi.fn(),
}));
vi.mock("../../src/exams/exam-repository", () => ({
    findLatestExamByLessonId: vi.fn(),
    hasPassedLessonExam: vi.fn(),
}));

describe("isLessonUnlockedForStudent", () => {
    const fakePool = {} as Pool;
    const STUDENT_ID = 5;
    const LESSON = { id: 13, courseId: 3, title: "PHP 2", position: 2 };
    const PREVIOUS_LESSON_ID = 12;
    const PREVIOUS_EXAM = {
        examId: 8,
        lessonId: PREVIOUS_LESSON_ID,
        version: 1,
        title: "PHP basics",
        passThreshold: 700,
    };

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("should be unlocked for the first lesson of the course", async () => {
        // Arrange
        vi.mocked(findPreviousLessonId).mockResolvedValue(null);

        // Act
        const result = await isLessonUnlockedForStudent(fakePool, STUDENT_ID, LESSON);

        // Assert
        expect(findPreviousLessonId).toHaveBeenCalledWith(
            fakePool,
            LESSON.courseId,
            LESSON.position,
        );
        expect(result).toBe(true);
        expect(findLatestExamByLessonId).not.toHaveBeenCalled();
    });

    it("should be unlocked when the previous lesson has no exam", async () => {
        // Arrange
        vi.mocked(findPreviousLessonId).mockResolvedValue(PREVIOUS_LESSON_ID);
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(null);

        // Act
        const result = await isLessonUnlockedForStudent(fakePool, STUDENT_ID, LESSON);

        // Assert
        expect(result).toBe(true);
        expect(hasPassedLessonExam).not.toHaveBeenCalled();
    });

    it("should be unlocked when the previous exam has a threshold of 0", async () => {
        // Arrange
        vi.mocked(findPreviousLessonId).mockResolvedValue(PREVIOUS_LESSON_ID);
        vi.mocked(findLatestExamByLessonId).mockResolvedValue({
            ...PREVIOUS_EXAM,
            passThreshold: 0,
        });

        // Act
        const result = await isLessonUnlockedForStudent(fakePool, STUDENT_ID, LESSON);

        // Assert
        expect(result).toBe(true);
        expect(hasPassedLessonExam).not.toHaveBeenCalled();
    });

    it("should be unlocked when the student passed the previous exam", async () => {
        // Arrange
        vi.mocked(findPreviousLessonId).mockResolvedValue(PREVIOUS_LESSON_ID);
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(PREVIOUS_EXAM);
        vi.mocked(hasPassedLessonExam).mockResolvedValue(true);

        // Act
        const result = await isLessonUnlockedForStudent(fakePool, STUDENT_ID, LESSON);

        // Assert
        expect(hasPassedLessonExam).toHaveBeenCalledWith(
            fakePool,
            STUDENT_ID,
            PREVIOUS_LESSON_ID,
        );
        expect(result).toBe(true);
    });

    it("should be locked when the student has not passed the previous exam yet", async () => {
        // Arrange
        vi.mocked(findPreviousLessonId).mockResolvedValue(PREVIOUS_LESSON_ID);
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(PREVIOUS_EXAM);
        vi.mocked(hasPassedLessonExam).mockResolvedValue(false);

        // Act
        const result = await isLessonUnlockedForStudent(fakePool, STUDENT_ID, LESSON);

        // Assert
        expect(result).toBe(false);
    });
});
