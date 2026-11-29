import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "mysql2/promise";
import { markLessonAsRead } from "../../src/progress/lesson-read-service";
import { LessonHasExamError } from "../../src/progress/lesson-read-error";
import { LessonNotFoundError } from "../../src/lessons/lesson-error";
import {
    findLessonAvailableToStudent,
    findLessonById,
} from "../../src/lessons/lesson-repository";
import { isLessonUnlockedForStudent } from "../../src/lessons/lesson-unlock";
import { findLatestExamByLessonId } from "../../src/exams/exam-repository";
import {
    findLessonReadAt,
    markLessonAsReadInDb,
} from "../../src/progress/lesson-read-repository";
import type { Lesson, LessonMetadata } from "../../src/lessons/lesson-types";
import type { ExamSummary } from "../../src/exams/exam-types";

vi.mock("../../src/lessons/lesson-repository", () => ({
    findLessonById: vi.fn(),
    findLessonAvailableToStudent: vi.fn(),
}));
vi.mock("../../src/lessons/lesson-unlock", () => ({
    isLessonUnlockedForStudent: vi.fn(),
}));
vi.mock("../../src/exams/exam-repository", () => ({
    findLatestExamByLessonId: vi.fn(),
}));
vi.mock("../../src/progress/lesson-read-repository", () => ({
    markLessonAsReadInDb: vi.fn(),
    findLessonReadAt: vi.fn(),
}));

const pool = {} as Pool;
const USER_ID = 42;
const LESSON_ID = 5;
const COURSE_ID = 3;
const READ_AT = new Date("2030-01-05T10:00:00Z");

const LESSON: Lesson = { id: LESSON_ID, courseId: COURSE_ID, title: "Reading", position: 2 };
const AVAILABLE: LessonMetadata = { ...LESSON, availableFrom: null };
const EXAM: ExamSummary = {
    examId: 9,
    lessonId: LESSON_ID,
    version: 1,
    title: "MCQ",
    passThreshold: 2,
    maxScore: 3,
};

// the happy path: the student can open the lesson and it has no exam
function mockReadableLessonWithoutExam() {
    vi.mocked(findLessonById).mockResolvedValue(LESSON);
    vi.mocked(findLessonAvailableToStudent).mockResolvedValue(AVAILABLE);
    vi.mocked(isLessonUnlockedForStudent).mockResolvedValue(true);
    vi.mocked(findLatestExamByLessonId).mockResolvedValue(null);
    vi.mocked(findLessonReadAt).mockResolvedValue(READ_AT);
}

beforeEach(() => {
    vi.resetAllMocks();
});

describe("markLessonAsRead", () => {
    it("should save the read and return the read date", async () => {
        // Arrange
        mockReadableLessonWithoutExam();

        // Act
        const result = await markLessonAsRead(pool, USER_ID, LESSON_ID);

        // Assert
        expect(markLessonAsReadInDb).toHaveBeenCalledWith(pool, USER_ID, LESSON_ID);
        expect(result).toEqual({ lessonId: LESSON_ID, readAt: READ_AT });
    });

    it("should check the access with the course of the lesson", async () => {
        // Arrange
        mockReadableLessonWithoutExam();

        // Act
        await markLessonAsRead(pool, USER_ID, LESSON_ID);

        // Assert
        expect(findLessonAvailableToStudent).toHaveBeenCalledWith(
            pool,
            USER_ID,
            COURSE_ID,
            LESSON_ID,
            expect.any(Date),
        );
        expect(isLessonUnlockedForStudent).toHaveBeenCalledWith(pool, USER_ID, AVAILABLE);
    });

    it("should throw LessonNotFoundError when the lesson does not exist", async () => {
        // Arrange
        mockReadableLessonWithoutExam();
        vi.mocked(findLessonById).mockResolvedValue(null);

        // Act & Assert
        await expect(markLessonAsRead(pool, USER_ID, LESSON_ID)).rejects.toBeInstanceOf(LessonNotFoundError);
        expect(markLessonAsReadInDb).not.toHaveBeenCalled();
    });

    it("should throw LessonNotFoundError when the student cannot open the lesson (other class, not released...)", async () => {
        // Arrange
        mockReadableLessonWithoutExam();
        vi.mocked(findLessonAvailableToStudent).mockResolvedValue(null);

        // Act & Assert
        await expect(markLessonAsRead(pool, USER_ID, LESSON_ID)).rejects.toBeInstanceOf(LessonNotFoundError);
        expect(markLessonAsReadInDb).not.toHaveBeenCalled();
    });

    it("should throw LessonNotFoundError when the lesson is still locked by the previous exam", async () => {
        // Arrange
        mockReadableLessonWithoutExam();
        vi.mocked(isLessonUnlockedForStudent).mockResolvedValue(false);

        // Act & Assert
        await expect(markLessonAsRead(pool, USER_ID, LESSON_ID)).rejects.toBeInstanceOf(LessonNotFoundError);
        expect(markLessonAsReadInDb).not.toHaveBeenCalled();
    });

    it("should throw LessonHasExamError when the lesson has an exam", async () => {
        // Arrange
        mockReadableLessonWithoutExam();
        vi.mocked(findLatestExamByLessonId).mockResolvedValue(EXAM);

        // Act & Assert
        await expect(markLessonAsRead(pool, USER_ID, LESSON_ID)).rejects.toBeInstanceOf(LessonHasExamError);
        expect(markLessonAsReadInDb).not.toHaveBeenCalled();
    });
});
